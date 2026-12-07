import flet as ft
import subprocess
import sys
import threading
import json
import os
import time
from typing import List, Dict, Any, Optional

try:
    import pandas as pd
except Exception:
    pd = None

ROOT = os.path.dirname(os.path.dirname(__file__)) if os.path.dirname(__file__) else os.getcwd()
SCRAPER_DIR = os.path.join(ROOT, "server", "scraper")
if SCRAPER_DIR not in sys.path:
    sys.path.insert(0, SCRAPER_DIR)
from filter_urls import location_fields
SCRAPER_SCRIPT = os.path.join(ROOT, "server", "scraper", "car_scraper.py")
STOP_SIGNAL_PATH = os.path.join(os.getcwd(), "STOP_SIGNAL.txt")
STATE_FILE = os.path.join(os.getcwd(), "app_state.json")

# Utilities

def write_stop_signal():
    try:
        with open(STOP_SIGNAL_PATH, "w", encoding="utf-8") as f:
            f.write("stop")
    except Exception as e:
        print("Failed to write stop signal:", e)


def remove_stop_signal():
    try:
        if os.path.exists(STOP_SIGNAL_PATH):
            os.remove(STOP_SIGNAL_PATH)
    except Exception:
        pass


def save_app_state(state_data: Dict[str, Any]):
    """Save app state to JSON file"""
    try:
        with open(STATE_FILE, 'w', encoding='utf-8') as f:
            json.dump(state_data, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"Erro ao salvar estado: {e}")


def load_app_state() -> Dict[str, Any]:
    """Load app state from JSON file"""
    try:
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
    except Exception as e:
        print(f"Erro ao carregar estado: {e}")
    return {}


class ScraperApp:
    def __init__(self, page: ft.Page):
        self.page = page
        self.child: Optional[subprocess.Popen] = None
        self.results: List[Dict[str, Any]] = []
        self.filtered_results: List[Dict[str, Any]] = []
        self.liked_items: set = set()
        self.hidden_items: set = set()
        self.ranking_list: List[str] = []
        self.ranking_descriptions: Dict[str, str] = {}
        self.preferences: Dict[str, Any] = {
            'quilometragem': 4,
            'potenciaMotor': 3,
            'portas': 2,
            'ano': 1,
        }
        self.best_match_link: Optional[str] = None
        self.load_state()
        self.create_ui()
        remove_stop_signal()

    def create_ui(self):
        p = self.page
        p.title = "MelhorCarro - Flet"
        p.window_width = 1400
        p.window_height = 900

        # Loading screen elements
        self.loading_visible = False
        self.cars_found = ft.Text("0", size=28, weight="bold", color="#2563EB")
        self.elapsed_time = ft.Text("⏱️ Tempo: 0s", size=12, color="#666")
        self.loading_logs_column = ft.Column(
            controls=[],
            scroll=ft.ScrollMode.AUTO,
            expand=True,
        )
        self.loading_logs = ft.Container(
            content=self.loading_logs_column,
            height=200,
            bgcolor="#1f2937",
            padding=12,
            border_radius=8,
        )
        self.loading_overlay = ft.Container(
            content=ft.Column([
                ft.Container(height=20),
                ft.Column([
                    ft.Container(
                        content=ft.Column([
                            ft.Text("🔄", size=48),
                        ], alignment=ft.MainAxisAlignment.CENTER),
                        height=100,
                        width=100,
                        alignment=ft.alignment.center,
                    ),
                    ft.Text("🔍 Coletando Carros", size=24, weight="bold", text_align=ft.TextAlign.CENTER),
                    ft.Row([
                        ft.Text("Encontrados: ", size=14),
                        self.cars_found,
                        ft.Text(" carros", size=14),
                    ], alignment=ft.MainAxisAlignment.CENTER),
                    self.elapsed_time,
                    ft.Container(height=10),
                    ft.Container(
                        content=ft.Column([
                            ft.Text("💡 Dicas Úteis:", size=12, weight="bold", color="#1e40af"),
                            ft.Text("✓ Verifique se os filtros estão corretos", size=11, color="#1e40af"),
                            ft.Text("✓ A busca pode levar alguns minutos", size=11, color="#1e40af"),
                            ft.Text("✓ Resultados serão filtrados pelo preço máximo", size=11, color="#1e40af"),
                            ft.Text("✓ Use o botão 'Parar' para interromper", size=11, color="#1e40af"),
                        ], spacing=4),
                        padding=12,
                        bgcolor="#eff6ff",
                        border_radius=8,
                        border="1px solid #bfdbfe",
                    ),
                    ft.Container(height=10),
                    ft.Container(
                        content=ft.Column([
                            ft.Text("🔄 O que está acontecendo:", size=12, weight="bold", color="#92400e"),
                            ft.Text("• Varrendo múltiplos portais de vendas", size=11, color="#92400e"),
                            ft.Text("• Aplicando seus filtros (preço, ano, km, etc)", size=11, color="#92400e"),
                            ft.Text("• Removendo duplicatas", size=11, color="#92400e"),
                            ft.Text("• Compilando resultados...", size=11, color="#92400e"),
                        ], spacing=4),
                        padding=12,
                        bgcolor="#fef3c7",
                        border_radius=8,
                        border="1px solid #fcd34d",
                    ),
                    ft.Container(height=10),
                    ft.Text("📋 Log Detalhado:", size=12, weight="bold", color="#ddd"),
                    self.loading_logs,
                ], spacing=8, scroll=ft.ScrollMode.AUTO, horizontal_alignment=ft.CrossAxisAlignment.CENTER, width=600),
            ], alignment=ft.MainAxisAlignment.CENTER),
            bgcolor="rgba(0, 0, 0, 0.9)",
            expand=True,
            visible=False,
        )

        # Filters column
        self.cidade = ft.TextField(label="Localização (cidade)", value="belo-horizonte", width=280)
        self.ano_min = ft.TextField(label="Ano Mínimo", value="2014", width=140)
        self.ano_max = ft.TextField(label="Ano Máximo", value=str(time.localtime().tm_year), width=140)
        self.preco_min = ft.TextField(label="Preço Mínimo (R$)", value="0", width=140)
        self.preco_max = ft.TextField(label="Preço Máximo (R$)", value="20000", width=140)
        self.km_min = ft.TextField(label="KM Mínimo", value="", width=140)
        self.km_max = ft.TextField(label="KM Máximo", value="", width=140)

        self.marca = ft.TextField(label="Marca", value="", width=280)
        self.modelo = ft.TextField(label="Modelo", value="", width=280)
        self.carroceria = ft.TextField(label="Carroceria", value="", width=280)

        self.combustivel = ft.TextField(label="Combustível", value="", width=200)
        self.portas = ft.TextField(label="Portas", value="", width=120)
        self.transmissao = ft.TextField(label="Transmissão", value="", width=160)
        self.cor = ft.TextField(label="Cor", value="", width=160)
        self.motor = ft.TextField(label="Motor", value="", width=160)
        self.direcao = ft.TextField(label="Direção", value="", width=160)
        self.tracao = ft.TextField(label="Tração", value="", width=160)
        self.aceita_troca = ft.Checkbox(label="Aceita troca", value=False)
        self.blindado = ft.Checkbox(label="Blindado", value=False)
        self.versao = ft.TextField(label="Versão", value="", width=200)
        self.tipo_veiculo = ft.TextField(label="Tipo de Veículo", value="", width=200)
        self.situacao = ft.TextField(label="Situação", value="", width=200)

        # Portals
        self.portal_olx = ft.Checkbox(label="OLX", value=True)
        self.portal_webmotors = ft.Checkbox(label="Webmotors", value=True)
        self.portal_ml = ft.Checkbox(label="Mercado Livre", value=True)
        self.portal_seminovos = ft.Checkbox(label="Seminovos", value=True)
        self.portal_localiza = ft.Checkbox(label="Localiza", value=False)
        self.portal_unidas = ft.Checkbox(label="Unidas", value=False)

        self.capture_details = ft.Checkbox(label="Capturar detalhes", value=True)
        self.manual_captcha = ft.Checkbox(
            label="Resolver CAPTCHA manualmente",
            value=False,
            tooltip="Abre o Firefox e aguarda sua verificacao antes de continuar",
        )
        self.capture_details.tooltip = "Abrir páginas de detalhe para extrair informações adicionais"

        self.forbidden = ft.TextField(label="Palavras proibidas (vírgula-separadas)", value="", width=360)
        self.zenrows_key = ft.TextField(label="ZenRows API Key (opcional)", value="", width=360)

        # Controls
        self.start_btn = ft.ElevatedButton("Iniciar Scraping", on_click=self.on_start)
        self.stop_btn = ft.ElevatedButton("Parar Scraping", on_click=self.on_stop, bgcolor=ft.Colors.RED)
        self.stop_btn.disabled = True
        self.import_btn = ft.ElevatedButton("Importar Excel/CSV", on_click=self.on_import)
        self.export_btn = ft.ElevatedButton("Exportar Excel", on_click=self.on_export)
        self.export_btn.disabled = True

        # Results controls
        self.search_field = ft.TextField(label="Pesquisar nos resultados", value="", width=600, on_change=self._on_search_change)
        self.sort_dropdown = ft.Dropdown(width=200, label="Ordenar por", options=[
            ft.dropdown.Option("Nome"),
            ft.dropdown.Option("Preço: Menor para Maior"),
            ft.dropdown.Option("Preço: Maior para Menor"),
            ft.dropdown.Option("KM: Menor para Maior"),
            ft.dropdown.Option("KM: Maior para Menor"),
            ft.dropdown.Option("Ano: Mais Novo"),
            ft.dropdown.Option("Ano: Mais Antigo"),
            ft.dropdown.Option("Curtidos"),
        ], on_change=self._on_sort_change)
        self.sort_dropdown.value = "Nome"
        self.preferences_btn = ft.ElevatedButton("Suas Preferências", on_click=lambda e: self._show_preferences(e))
        self.ranking_btn = ft.ElevatedButton("Ranking", on_click=lambda e: self._show_ranking(e))



        # Logs and results
        self.log_area = ft.Text(value="", selectable=True)
        self.results_view = ft.Column(controls=[], scroll=ft.ScrollMode.AUTO, spacing=8, expand=True)

        left_col = ft.Column([ft.Text("Filtros de Busca", style="headlineSmall"),
                              self.cidade,
                              ft.Row([self.ano_min, self.ano_max]),
                              ft.Row([self.preco_min, self.preco_max]),
                              ft.Row([self.km_min, self.km_max]),
                              self.marca,
                              self.modelo,
                              self.carroceria,
                              ft.Row([self.combustivel, self.portas, self.transmissao]),
                              ft.Row([self.cor, self.motor, self.direcao]),
                              ft.Row([self.tracao, self.versao, self.tipo_veiculo]),
                              ft.Row([self.aceita_troca, self.blindado]),
                              self.situacao,
                              ft.Divider(),
                              ft.Text("Portais"),
                              ft.Row([self.portal_olx, self.portal_webmotors, self.portal_ml]),
                              ft.Row([self.portal_seminovos, self.portal_localiza, self.portal_unidas]),
                              ft.Divider(),
                              self.capture_details,
                              self.manual_captcha,
                              self.forbidden,
                              self.zenrows_key,
                              ft.Row([self.start_btn, self.stop_btn]),
                              ft.Row([self.import_btn, self.export_btn]),
                              ], scroll=ft.ScrollMode.AUTO, width=340)

        # Results column with search and sort controls
        results_header = ft.Column([
            ft.Row([ft.Container(content=ft.Image(src='data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="white" d="M3 11c0-1.1.9-2 2-2h1.2l1.6-3.2C8.1 4 8.5 3.8 8.9 3.8H15c.4 0 .8.2 1.1.4L17.7 9H19c1.1 0 2 .9 2 2v2c0 .6-.4 1-1 1h-1c-.6 0-1-.4-1-1v-1H7v1c0 .6-.4 1-1 1H5c-.6 0-1-.4-1-1v-2zM6.5 17c-.8 0-1.5.7-1.5 1.5S5.7 20 6.5 20s1.5-.7 1.5-1.5S7.3 17 6.5 17zm11 0c-.8 0-1.5.7-1.5 1.5S16.7 20 17.5 20s1.5-.7 1.5-1.5S18.3 17 17.5 17z"/></svg>'), bgcolor="#2563EB", padding=6, border_radius=6), ft.Text("MelhorCarro", style="titleMedium")], spacing=10),
            ft.Text("Resultados", style="headlineSmall"),
            ft.Row([
                self.search_field,
                self.sort_dropdown,
            ], wrap=True),
            ft.Row([
                self.preferences_btn,
                self.ranking_btn,
            ], spacing=10),
        ], spacing=8)

        right_col = ft.Column([
            results_header,
            self.results_view,
            ft.Divider(),
            ft.Text("Logs:", size=12),
            ft.Container(content=self.log_area, padding=8, bgcolor="#f5f5f5", height=60)
        ], expand=True)

        # Main layout with loading overlay
        main_content = ft.Stack([
            ft.Row([left_col, ft.VerticalDivider(), right_col], expand=True),
            self.loading_overlay,
        ], expand=True)

        p.add(main_content)

    def append_log(self, msg: str):
        timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
        self.log_area.value = (self.log_area.value + f"[{timestamp}] {msg}\n")[-20000:]
        self.page.update()

    def show_loading_screen(self):
        self.loading_visible = False
        self.loading_start_time = time.time()
        self.loading_overlay.visible = False
        self.loading_logs_column.controls.clear()
        self.cars_found.value = "0"
        self.page.update()

    def hide_loading_screen(self):
        self.loading_visible = False
        self.loading_overlay.visible = False
        self.page.update()

    def update_loading_stats(self, cars_count: int):
        self.cars_found.value = str(cars_count)
        if hasattr(self, 'loading_start_time'):
            elapsed = int(time.time() - self.loading_start_time)
            self.elapsed_time.value = f"⏱️ Tempo: {elapsed}s"
        self.page.update()

    def add_loading_log(self, msg: str):
        if self.loading_visible:
            log_text = ft.Text(
                f"• {msg}",
                size=10,
                color="#ddd",
                selectable=True,
            )
            self.loading_logs_column.controls.append(log_text)
            if len(self.loading_logs_column.controls) > 100:
                self.loading_logs_column.controls.pop(0)
            self.loading_logs_column.scroll_to(offset=-1, duration=100)
            self.page.update()

    def show_image_dialog(self, image_url: str, title: str = "Imagem"):
        try:
            img = ft.Image(src=image_url, width=900, height=600, fit=ft.ImageFit.CONTAIN)
            dlg = ft.AlertDialog(content=ft.Column([ft.Text(title), img], tight=True), actions=[ft.TextButton("Fechar", on_click=lambda e: self._close_dialog())], modal=True)
            self._current_dialog = dlg
            self.page.dialog = dlg
            dlg.open = True
            self.page.update()
        except Exception as e:
            self.append_log(f"Erro ao abrir imagem: {e}")

    def _close_dialog(self):
        try:
            if hasattr(self, '_current_dialog') and self._current_dialog:
                self._current_dialog.open = False
                self.page.dialog = None
                self.page.update()
        except Exception:
            pass

    def _on_search_change(self, e):
        self._apply_filters()

    def _on_sort_change(self, e):
        self._apply_filters()

    def _apply_filters(self):
        search_term = self.search_field.value.lower()
        sort_by = self.sort_dropdown.value or "Nome"

        self.filtered_results = []
        for item in self.results:
            name = str(item.get('Nome do Carro') or item.get('nome') or '').lower()
            marca = str(item.get('Marca') or item.get('marca') or '').lower()
            modelo = str(item.get('Modelo') or item.get('modelo') or '').lower()
            valor = str(item.get('Valor') or item.get('valor') or '').lower()

            if search_term in name or search_term in marca or search_term in modelo or search_term in valor:
                self.filtered_results.append(item)

        self._sort_results(sort_by)
        self.refresh_results_table()

    def _sort_results(self, sort_by: str):
        if sort_by == "Preço: Menor para Maior":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('Valor') or x.get('valor') or '0'), reverse=False)
        elif sort_by == "Preço: Maior para Menor":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('Valor') or x.get('valor') or '0'), reverse=True)
        elif sort_by == "KM: Menor para Maior":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('KM') or x.get('Quilometragem') or '999999999'), reverse=False)
        elif sort_by == "KM: Maior para Menor":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('KM') or x.get('Quilometragem') or '0'), reverse=True)
        elif sort_by == "Ano: Mais Novo":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('Ano') or '0'), reverse=True)
        elif sort_by == "Ano: Mais Antigo":
            self.filtered_results.sort(key=lambda x: self._extract_number(x.get('Ano') or '0'), reverse=False)
        elif sort_by == "Curtidos":
            self.filtered_results.sort(key=lambda x: x.get('Link') or x.get('link') or '' in self.liked_items, reverse=True)
        else:
            self.filtered_results.sort(key=lambda x: str(x.get('Nome do Carro') or x.get('nome') or ''))

    def _extract_number(self, value: str) -> float:
        if not value:
            return 0
        import re
        match = re.search(r'\d+\.?\d*', str(value).replace(',', '.'))
        return float(match.group()) if match else 0

    def _show_preferences(self, e):
        try:
            criteria = [
                ("Quilometragem", "quilometragem", "🛣️ Quanto menor, melhor"),
                ("Potência do Motor", "potenciaMotor", "🏎️ Quanto maior, melhor"),
                ("Portas", "portas", "🚪 Quantidade de portas"),
                ("Ano", "ano", "📅 Quanto mais recente, melhor"),
            ]

            pref_controls = []

            def create_priority_buttons(key):
                def on_button_click(level):
                    self.preferences[key] = level
                    self.refresh_results_table()
                    self.append_log(f"Preferência '{key}' atualizada para nível {level}")

                buttons = []
                for level in range(1, 6):
                    is_selected = self.preferences.get(key, 0) == level
                    btn = ft.Container(
                        content=ft.Text(str(level), size=12, weight="bold", color="white" if is_selected else "#333"),
                        bgcolor="#2563EB" if is_selected else "#e0e0e0",
                        padding=12,
                        border_radius=6,
                        on_click=lambda e, l=level: on_button_click(l),
                        alignment=ft.alignment.center,
                    )
                    buttons.append(btn)

                return ft.Row(buttons, spacing=8, wrap=True)

            for label, key, description in criteria:
                val = self.preferences.get(key, 0)

                pref_controls.append(
                    ft.Container(
                        content=ft.Column([
                            ft.Column([
                                ft.Text(label, size=14, weight="bold"),
                                ft.Text(description, size=12, color="#666"),
                            ]),
                            ft.Text("Nível de Prioridade (1-5):", size=11, weight="bold", color="#2563EB"),
                            create_priority_buttons(key),
                            ft.Text(f"Selecionado: Nível {val}", size=12, color="#10b981", weight="bold"),
                        ], spacing=8),
                        padding=16,
                        bgcolor="#f5f5f5",
                        border_radius=8,
                        border="2px solid #e0e0e0",
                    )
                )

            def reset_preferences():
                self.preferences = {
                    'quilometragem': 4,
                    'potenciaMotor': 3,
                    'portas': 2,
                    'ano': 1,
                }
                self.refresh_results_table()
                self.append_log("Preferências restauradas ao padrão")

            def on_save(e):
                self.save_state()
                self.refresh_results_table()
                self.append_log("Preferências salvas!")

            action_buttons = ft.Row([
                ft.ElevatedButton("Restaurar Padrão", on_click=lambda e: reset_preferences()),
                ft.ElevatedButton("Salvar e Aplicar", on_click=on_save),
            ], spacing=8, wrap=True)

            content = ft.Column(pref_controls + [
                ft.Divider(),
                action_buttons,
            ], scroll=ft.ScrollMode.AUTO, spacing=16, width=600, height=600)

            dlg = ft.AlertDialog(
                title=ft.Text("🎯 Selecione Suas Preferências de Busca"),
                content=content,
                actions=[
                    ft.TextButton("Fechar", on_click=lambda e: self._close_preferences_dialog()),
                ],
                modal=True,
            )
            self._preferences_dialog = dlg
            self.page.dialog = dlg
            dlg.open = True
            self.page.update()
        except Exception as ex:
            self.append_log(f"Erro ao abrir preferências: {ex}")

    def _close_preferences_dialog(self):
        if hasattr(self, '_preferences_dialog'):
            self._preferences_dialog.open = False
            self.page.update()

    def _show_ranking(self, e):
        try:
            liked_items = [item for item in self.results if (item.get('Link') or item.get('link') or '') in self.liked_items]

            if not liked_items:
                dlg = ft.AlertDialog(
                    title=ft.Text("Ranking"),
                    content=ft.Text("Nenhum carro curtido encontrado."),
                    actions=[ft.TextButton("Fechar", on_click=lambda e: self._close_ranking_dialog())],
                    modal=True,
                )
                self.page.dialog = dlg
                dlg.open = True
                self.page.update()
                return

            ranking_items = {}
            for item in liked_items:
                link = item.get('Link') or item.get('link') or ''
                if link:
                    ranking_items[link] = item

            ranking_controls = []

            if not self.ranking_list:
                self.ranking_list = list(liked_items[i].get('Link') or liked_items[i].get('link') or '' for i in range(len(liked_items)))

            for position, link in enumerate(self.ranking_list):
                if link in ranking_items:
                    item = ranking_items[link]
                    name = item.get('Nome do Carro') or item.get('nome') or 'Carro'
                    valor = item.get('Valor') or ''
                    desc = self.ranking_descriptions.get(link, '')

                    desc_field = ft.TextField(
                        label="Por que esse carro?",
                        value=desc,
                        multiline=True,
                        min_lines=2,
                        width=400,
                        on_change=lambda e, l=link: self.ranking_descriptions.update({l: e.control.value})
                    )

                    ranking_controls.append(
                        ft.Container(
                            content=ft.Column([
                                ft.Row([
                                    ft.Text(f"{position + 1}º lugar", size=18, weight="bold", color="#2563EB"),
                                    ft.Text(name, size=14, weight="bold"),
                                    ft.Text(valor, size=12, color="#16a34a"),
                                ], spacing=12, vertical_alignment=ft.CrossAxisAlignment.CENTER),
                                desc_field,
                            ], spacing=8),
                            padding=12,
                            bgcolor="#f9f9f9",
                            border_radius=8,
                            border="1px solid #e0e0e0",
                        )
                    )

            def move_up(link):
                if link in self.ranking_list:
                    idx = self.ranking_list.index(link)
                    if idx > 0:
                        self.ranking_list[idx], self.ranking_list[idx-1] = self.ranking_list[idx-1], self.ranking_list[idx]
                        self._show_ranking(None)

            def move_down(link):
                if link in self.ranking_list:
                    idx = self.ranking_list.index(link)
                    if idx < len(self.ranking_list) - 1:
                        self.ranking_list[idx], self.ranking_list[idx+1] = self.ranking_list[idx+1], self.ranking_list[idx]
                        self._show_ranking(None)

            ranking_with_buttons = []
            for idx, link in enumerate(self.ranking_list):
                if link in ranking_items:
                    item = ranking_items[link]
                    name = item.get('Nome do Carro') or item.get('nome') or 'Carro'
                    valor = item.get('Valor') or ''
                    desc = self.ranking_descriptions.get(link, '')

                    desc_field = ft.TextField(
                        label="Por que esse carro?",
                        value=desc,
                        multiline=True,
                        min_lines=2,
                        width=400,
                        on_change=lambda e, l=link: self.ranking_descriptions.update({l: e.control.value})
                    )

                    buttons = []
                    if idx > 0:
                        buttons.append(ft.IconButton(ft.Icons.ARROW_UPWARD, on_click=lambda e, l=link: move_up(l)))
                    if idx < len(self.ranking_list) - 1:
                        buttons.append(ft.IconButton(ft.Icons.ARROW_DOWNWARD, on_click=lambda e, l=link: move_down(l)))

                    ranking_with_buttons.append(
                        ft.Container(
                            content=ft.Column([
                                ft.Row([
                                    ft.Text(f"{idx + 1}º", size=18, weight="bold", color="#2563EB", width=50),
                                    ft.Column([
                                        ft.Text(name, size=14, weight="bold"),
                                        ft.Text(valor, size=12, color="#16a34a"),
                                    ], expand=True),
                                    ft.Row(buttons, spacing=4),
                                ], spacing=12, vertical_alignment=ft.CrossAxisAlignment.CENTER),
                                desc_field,
                            ], spacing=8),
                            padding=12,
                            bgcolor="#f9f9f9",
                            border_radius=8,
                            border="1px solid #e0e0e0",
                        )
                    )

            content_col = ft.Column(
                controls=ranking_with_buttons if ranking_with_buttons else [ft.Text("Nenhum carro para rankear.")],
                scroll=ft.ScrollMode.AUTO,
                spacing=8,
            )

            def on_save(e):
                self.save_state()
                self.append_log("Ranking salvo com sucesso!")

            dlg = ft.AlertDialog(
                title=ft.Text("🏆 Rankear Carros Curtidos"),
                content=content_col,
                actions=[
                    ft.TextButton("Salvar", on_click=on_save),
                    ft.TextButton("Fechar", on_click=lambda e: self._close_ranking_dialog()),
                ],
                modal=True,
            )
            self._ranking_dialog = dlg
            self.page.dialog = dlg
            dlg.open = True
            self.page.update()
        except Exception as ex:
            self.append_log(f"Erro ao abrir ranking: {ex}")

    def _close_ranking_dialog(self):
        if hasattr(self, '_ranking_dialog'):
            self._ranking_dialog.open = False
            self.page.update()

    def _calculate_best_match(self) -> Optional[str]:
        """Calculate the best matching car based on preferences"""
        if not self.filtered_results:
            return None

        def calculate_score(item):
            score = 0
            total_weight = sum(self.preferences.values())
            if total_weight == 0:
                return 0

            peso_km = self.preferences.get('quilometragem', 0)
            peso_potencia = self.preferences.get('potenciaMotor', 0)
            peso_portas = self.preferences.get('portas', 0)
            peso_ano = self.preferences.get('ano', 0)

            # KM (lower is better - inverse score)
            try:
                km_str = str(item.get('KM') or item.get('Quilometragem') or '999999').replace('.', '').replace(',', '')
                km = int(''.join(filter(str.isdigit, km_str)) or '0')
                km_score = max(0, 10 - (km / 20000)) * peso_km
                score += km_score
            except:
                pass

            # Potência (higher is better)
            try:
                potencia_str = str(item.get('Motor') or item.get('Potência do Motor') or item.get('Potência') or '0')
                potencia = int(''.join(filter(str.isdigit, potencia_str)) or '0')
                potencia_score = (potencia / 500) * 10 * peso_potencia if potencia > 0 else 0
                score += potencia_score
            except:
                pass

            # Portas (higher is better)
            try:
                portas_str = str(item.get('Portas') or '0')
                portas = int(''.join(filter(str.isdigit, portas_str)) or '0')
                portas_score = (portas / 5) * 10 * peso_portas
                score += portas_score
            except:
                pass

            # Ano (newer is better)
            try:
                ano = int(item.get('Ano') or '2000')
                ano_score = ((ano - 2000) / 25) * 10 * peso_ano
                score += ano_score
            except:
                pass

            return score

        best_item = None
        best_score = -1
        best_link = None

        for item in self.filtered_results:
            link = item.get('Link') or item.get('link') or ''
            if link in self.hidden_items:
                continue
            score = calculate_score(item)
            if score > best_score:
                best_score = score
                best_item = item
                best_link = link

        return best_link

    def _calculate_ranking(self) -> List[Dict[str, Any]]:
        ranked = []
        total_weight = sum(self.preferences.values())

        for item in self.filtered_results:
            score = 0

            km_val = self._extract_number(item.get('KM') or item.get('Quilometragem') or '999999999')
            km_weight = self.preferences.get('quilometragem', 4) / total_weight if total_weight > 0 else 0
            score += (1 - min(km_val / 500000, 1)) * 100 * km_weight

            potencia_val = self._extract_number(item.get('Potência do Motor') or item.get('potencia_motor') or '0')
            potencia_weight = self.preferences.get('potenciaMotor', 3) / total_weight if total_weight > 0 else 0
            score += (potencia_val / 500) * 100 * potencia_weight

            portas_val = self._extract_number(item.get('Portas') or item.get('portas') or '0')
            portas_weight = self.preferences.get('portas', 2) / total_weight if total_weight > 0 else 0
            score += (portas_val / 5) * 100 * portas_weight

            ano_val = self._extract_number(item.get('Ano') or item.get('ano') or '2000')
            ano_weight = self.preferences.get('ano', 1) / total_weight if total_weight > 0 else 0
            score += (ano_val - 2000) / 25 * 100 * ano_weight

            link = item.get('Link') or item.get('link') or ''
            if link in self.liked_items:
                score += 50

            item_copy = item.copy()
            item_copy['_ranking_score'] = score
            ranked.append(item_copy)

        ranked.sort(key=lambda x: x.get('_ranking_score', 0), reverse=True)
        return ranked

    def _build_ranking_card(self, item: Dict[str, Any], position: int) -> ft.Card:
        name = item.get('Nome do Carro') or item.get('nome') or 'Carro'
        valor = item.get('Valor') or item.get('valor') or ''
        image_src = item.get('Imagem') or item.get('Image') or item.get('foto') or ''
        link = item.get('Link') or item.get('link') or ''

        def open_link():
            if link:
                try:
                    self.page.launch_url(link)
                except Exception as ex:
                    self.append_log(f"Erro ao abrir anúncio: {ex}")

        img = ft.Container(
            content=ft.Image(src=image_src, width=80, height=56, fit=ft.ImageFit.COVER),
            clip_behavior=ft.ClipBehavior.HARD_EDGE,
            border_radius=4,
        )

        return ft.Card(ft.Container(ft.Row([
            ft.Text(f"{position}", size=16, weight="bold", width=30),
            img,
            ft.Column([
                ft.Text(name, size=12, weight="bold"),
                ft.Text(valor, size=11),
            ], expand=True),
            ft.Row([
                ft.ElevatedButton("Abrir", on_click=lambda e: open_link(), height=32),
            ]),
        ], spacing=8, expand=True), padding=8), expand=False)

    def on_start(self, e):
        if self.child and self.child.poll() is None:
            self.append_log("Scraper já em execução")
            return

        self.show_loading_screen()

        filters = {
            "cidade": self.cidade.value,
            **location_fields(self.cidade.value or ""),
            "anoMin": self.ano_min.value,
            "anoMax": self.ano_max.value,
            "precoMin": self.preco_min.value,
            "precoMax": self.preco_max.value,
            "kmMin": self.km_min.value,
            "kmMax": self.km_max.value,
            "marca": self.marca.value,
            "modelo": self.modelo.value,
            "carroceria": self.carroceria.value,
            "combustivel": self.combustivel.value,
            "portas": self.portas.value,
            "transmissao": self.transmissao.value,
            "cor": self.cor.value,
            "motor": self.motor.value,
            "direcao": self.direcao.value,
            "tracao": self.tracao.value,
            "aceita_troca": self.aceita_troca.value,
            "blindado": self.blindado.value,
            "versao": self.versao.value,
            "tipo_veiculo": self.tipo_veiculo.value,
            "situacao": self.situacao.value,
            "portals": [],
            "captureDetails": self.capture_details.value,
            "capture_details": self.capture_details.value,
            "manualCaptcha": self.manual_captcha.value,
            "manual_captcha": self.manual_captcha.value,
            "forbiddenWords": [w.strip() for w in (self.forbidden.value or "").split(",") if w.strip()],
            "forbidden_words": [w.strip() for w in (self.forbidden.value or "").split(",") if w.strip()],
            "zenrowsApiKey": self.zenrows_key.value or None,
            "zenrows_api_key": self.zenrows_key.value or None,
            "km_min": self.km_min.value,
            "km_max": self.km_max.value,
        }
        if self.portal_olx.value:
            filters["portals"].append("OLX")
        if self.portal_webmotors.value:
            filters["portals"].append("Webmotors")
        if self.portal_ml.value:
            filters["portals"].append("Mercado Livre")
        if self.portal_seminovos.value:
            filters["portals"].append("Seminovos")
        if self.portal_localiza.value:
            filters["portals"].append("Localiza")
        if self.portal_unidas.value:
            filters["portals"].append("Unidas")

        filters_json = json.dumps(filters, ensure_ascii=False)
        self.append_log("Iniciando scraper com filtros: " + json.dumps(filters, ensure_ascii=False))
        remove_stop_signal()

        try:
            cmd = [sys.executable, "-u", SCRAPER_SCRIPT, filters_json]
            self.child = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
            self.stop_btn.disabled = False
            self.start_btn.disabled = True
            self.page.update()
            threading.Thread(target=self._read_output_thread, daemon=True).start()
            threading.Thread(target=self._read_error_thread, daemon=True).start()
        except Exception as ex:
            self.append_log(f"Erro ao iniciar processo Python: {ex}")

    def _read_output_thread(self):
        assert self.child and self.child.stdout
        for raw in self.child.stdout:
            line = raw.rstrip("\n")
            self.append_log(line)
            self.add_loading_log(line)
            if line.startswith("EVENT_JSON:"):
                payload = line[len("EVENT_JSON:"):]
                try:
                    item = json.loads(payload)
                    self.add_result(item)
                except Exception:
                    pass
            elif line.startswith("RESULTADO_JSON:"):
                payload = line[len("RESULTADO_JSON:"):]
                try:
                    data = json.loads(payload)
                    self.results = data
                    self.filtered_results = data.copy()
                    self.refresh_results_table()
                    self.append_log(f"Scraping finalizado com {len(data)} items")
                    self.add_loading_log(f"Scraping finalizado com {len(data)} items")
                    self.export_btn.disabled = False if len(data) > 0 else True
                    self.hide_loading_screen()
                    self.page.update()
                except Exception as e:
                    self.append_log(f"Erro ao parsear RESULTADO_JSON: {e}")
            elif line.startswith("EVENT_EXCEL_SAVED:"):
                fname = line[len("EVENT_EXCEL_SAVED:"):]
                self.append_log(f"Excel salvo pelo scraper: {fname}")
        self.append_log("Processo Python finalizado")
        self.add_loading_log("Processo finalizado")
        self.stop_btn.disabled = True
        self.start_btn.disabled = False
        self.hide_loading_screen()
        try:
            if self.child:
                self.child.stdout.close()
        except Exception:
            pass
        self.page.update()

    def _read_error_thread(self):
        assert self.child and self.child.stderr
        for raw in self.child.stderr:
            line = raw.rstrip("\n")
            self.append_log("ERR: " + line)

    def add_result(self, item: Dict[str, Any]):
        self.results.append(item)
        self.filtered_results = self.results.copy()
        self.update_loading_stats(len(self.results))
        card = self._build_card(item)
        self.results_view.controls.append(card)
        self.page.update()
        self.export_btn.disabled = False

        if len(self.results) % 5 == 0:
            self.save_state()

    def refresh_results_table(self):
        try:
            self.best_match_link = self._calculate_best_match()
            self.results_view.controls.clear()
            for item in self.filtered_results:
                link = item.get('Link') or item.get('link') or ''
                if link not in self.hidden_items:
                    self.results_view.controls.append(self._build_card(item))
            self.results_view.update()
        except Exception as e:
            self.append_log(f"Erro ao atualizar resultados: {e}")

    def _toggle_like(self, item: Dict[str, Any]):
        link = item.get('Link') or item.get('link') or ''
        if link:
            if link in self.liked_items:
                self.liked_items.remove(link)
                if link in self.ranking_list:
                    self.ranking_list.remove(link)
                if link in self.ranking_descriptions:
                    del self.ranking_descriptions[link]
            else:
                self.liked_items.add(link)
            self.save_state()
            self.refresh_results_table()

    def _toggle_hide(self, item: Dict[str, Any]):
        link = item.get('Link') or item.get('link') or ''
        if link:
            if link in self.hidden_items:
                self.hidden_items.remove(link)
            else:
                self.hidden_items.add(link)
            self.save_state()
            self.refresh_results_table()

    def _show_image_preview(self, image_src: str, title: str = ""):
        """Show image in a maximized preview modal"""
        def close_modal(e):
            dlg.open = False
            self.page.update()

        dlg = ft.AlertDialog(
            title=ft.Text(title or "Visualizar Imagem"),
            content=ft.Container(
                content=ft.Image(src=image_src, fit=ft.ImageFit.CONTAIN),
                width=700,
                height=600,
            ),
            actions=[ft.TextButton("Fechar", on_click=close_modal)],
            modal=True,
        )
        self.page.dialog = dlg
        dlg.open = True
        self.page.update()

    def _show_description(self, item: Dict[str, Any]):
        """Show description in a modal"""
        descricao = item.get('Descrição') or item.get('descricao') or 'Sem descrição disponível'
        nome = item.get('Nome do Carro') or item.get('nome') or 'Anúncio'

        def close_modal(e):
            dlg.open = False
            self.page.update()

        dlg = ft.AlertDialog(
            title=ft.Text(f"Descrição - {nome}"),
            content=ft.Container(
                content=ft.Column([
                    ft.Text(descricao, selectable=True, wrap=True)
                ], scroll=ft.ScrollMode.AUTO),
                width=600,
                height=500,
            ),
            actions=[ft.TextButton("Fechar", on_click=close_modal)],
            modal=True,
        )
        self.page.dialog = dlg
        dlg.open = True
        self.page.update()

    def _build_card(self, item: Dict[str, Any]) -> ft.Card:
        image_src = item.get('Imagem') or item.get('Image') or item.get('foto') or ''
        name = item.get('Nome do Carro') or item.get('nome') or 'Carro'
        valor = item.get('Valor') or item.get('valor') or ''
        link = item.get('Link') or item.get('link') or ''
        portal = item.get('Portal') or item.get('portal') or ''
        motor = item.get('Motor') or item.get('Potência do Motor') or item.get('Potência') or ''

        is_liked = link in self.liked_items
        is_hidden = link in self.hidden_items
        is_best_match = link == self.best_match_link

        destaque = [
            ("Ano", "Ano"),
            ("KM", "KM"),
            ("Portas", "Portas"),
            ("Combustível", "Combustível")
        ]
        detalhes_html = []
        if motor:
            detalhes_html.append(ft.Text(f"Potência: {motor}", size=12, weight="bold", color="#2563EB"))
        for label, key in destaque:
            val = item.get(key) or item.get(key.lower())
            if val:
                detalhes_html.append(ft.Text(f"{label}: {val}", size=12, weight="bold", color="#2563EB"))

        def open_link():
            if link:
                try:
                    self.page.launch_url(link)
                except Exception as ex:
                    self.append_log(f"Erro ao abrir anúncio: {ex}")

        def on_image_click(e):
            self._show_image_preview(image_src, name)

        image_container = ft.GestureDetector(
            content=ft.Image(src=image_src, width=120, height=90, fit=ft.ImageFit.COVER),
            on_tap=on_image_click,
        )

        card = ft.Card(
            ft.Container(
                ft.Row([
                    image_container,
                    ft.Column([
                        ft.Text(name, size=14, weight="bold"),
                        ft.Text(valor, size=12, color="#16a34a"),
                        ft.Text(f"📍 {portal}", size=10, color="#666") if portal else ft.Container(height=0),
                        ft.Column(detalhes_html) if detalhes_html else ft.Container(height=0),
                        ft.Row([
                            ft.ElevatedButton("Abrir", on_click=lambda e: open_link(), height=28),
                            ft.IconButton(
                                icon=ft.Icons.DESCRIPTION,
                                on_click=lambda e, item=item: self._show_description(item),
                                tooltip="Ver descrição",
                                height=28
                            ),
                            ft.IconButton(
                                icon=ft.Icons.FAVORITE if is_liked else ft.Icons.FAVORITE_BORDER,
                                icon_color="#e91e63" if is_liked else None,
                                on_click=lambda e, item=item: self._toggle_like(item),
                                tooltip="Curtir" if not is_liked else "Descurtir",
                                height=28
                            ),
                            ft.IconButton(
                                icon=ft.Icons.VISIBILITY_OFF if is_hidden else ft.Icons.VISIBILITY,
                                icon_color="#ff6b6b" if is_hidden else None,
                                on_click=lambda e, item=item: self._toggle_hide(item),
                                tooltip="Ocultar" if not is_hidden else "Mostrar",
                                height=28
                            )
                        ], spacing=4)
                    ], spacing=4, expand=True)
                ], alignment=ft.MainAxisAlignment.START, spacing=12),
                padding=10,
                border=f"3px solid #10b981" if is_best_match else None,
                border_radius=8,
            ),
            color="rgba(16, 185, 129, 0.1)" if is_best_match else None,
        )

        if is_best_match:
            card_with_badge = ft.Stack([
                card,
                ft.Container(
                    content=ft.Text("✨ Melhor Match", size=10, weight="bold", color="white"),
                    bgcolor="#10b981",
                    padding=ft.padding.symmetric(h=8, v=4),
                    border_radius=4,
                    offset=ft.transform.Offset(0, -1.3),
                    alignment=ft.alignment.top_center,
                )
            ])
            return card_with_badge

        return card


    def load_state(self):
        """Load saved state from file"""
        try:
            state = load_app_state()
            if state:
                self.results = state.get('results', [])
                self.filtered_results = state.get('filtered_results', [])
                self.liked_items = set(state.get('liked_items', []))
                self.hidden_items = set(state.get('hidden_items', []))
                self.ranking_list = state.get('ranking_list', [])
                self.ranking_descriptions = state.get('ranking_descriptions', {})
                self.preferences = state.get('preferences', self.preferences)
        except Exception as e:
            print(f"Erro ao carregar estado: {e}")

    def save_state(self):
        """Save app state to file"""
        try:
            state = {
                'results': self.results,
                'filtered_results': self.filtered_results,
                'liked_items': list(self.liked_items),
                'hidden_items': list(self.hidden_items),
                'ranking_list': self.ranking_list,
                'ranking_descriptions': self.ranking_descriptions,
                'preferences': self.preferences,
            }
            save_app_state(state)
        except Exception as e:
            print(f"Erro ao salvar estado: {e}")

    def on_stop(self, e):
        self.append_log("Solicitando parada do scraper...")
        self.add_loading_log("Parada solicitada pelo usuário")
        self.save_state()
        write_stop_signal()
        try:
            if self.child and self.child.poll() is None:
                try:
                    self.child.kill()
                    self.append_log("Processo Python morto pelo app.")
                except Exception as ex:
                    self.append_log(f"Erro ao matar child process: {ex}")
            else:
                self.append_log("Nenhum processo Python ativo.")
        except Exception as ex:
            self.append_log(f"Erro ao tentar parar: {ex}")
        self.stop_btn.disabled = True
        self.start_btn.disabled = False
        self.hide_loading_screen()
        self.page.update()

    def on_import(self, e):
        if pd is None:
            self.append_log("Pandas não instalado; import desabilitado.")
            return
        def pick_result(e: ft.FilePickerResultEvent):
            if not e.files:
                return
            f = e.files[0]
            try:
                path = f.path
                if path.lower().endswith('.csv'):
                    df = pd.read_csv(path)
                else:
                    df = pd.read_excel(path)
                self.results = df.to_dict(orient='records')
                self.filtered_results = self.results.copy()
                self.refresh_results_table()
                self.append_log(f"Importado {len(self.results)} registros de {path}")
                self.export_btn.disabled = False
            except Exception as ex:
                self.append_log(f"Erro ao importar arquivo: {ex}")
        fp = ft.FilePicker(on_result=pick_result)
        self.page.dialog = fp
        fp.pick_files(allow_multiple=False)

    def on_export(self, e):
        if pd is None:
            self.append_log("Pandas não instalado; export desabilitado.")
            return
        if not self.results:
            self.append_log("Sem resultados para exportar")
            return
        try:
            df = pd.DataFrame(self.results)
            fname = os.path.join(os.getcwd(), "anuncios_carros_flet.xlsx")
            df.to_excel(fname, index=False)
            self.append_log(f"Exportado Excel para {fname}")
        except Exception as ex:
            self.append_log(f"Erro ao exportar Excel: {ex}")


def main(page: ft.Page):
    ScraperApp(page)


if __name__ == "__main__":
    ft.app(target=main)
