import json
import unittest

import extract_listings as ex


WEBMOTORS_HTML = """
<script id="__NEXT_DATA__" type="application/json">%s</script>
<html><body><p>R$ 26.000</p><p>Copyright 2026</p></body></html>
""" % json.dumps(
    {
        "props": {
            "pageProps": {
                "catalogProps": {
                    "items": [
                        {
                            "name": "FORD BRONCO SPORT 2.0",
                            "image": ["https://image.webmotors.com.br/bronco.jpg"],
                            "offers": {
                                "price": "196900",
                                "url": "https://www.webmotors.com.br/comprar/ford/bronco-sport/20/4-portas/2025/82626082",
                            },
                        }
                    ]
                }
            }
        }
    }
)

OLX_LISTING = """
<a href="https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios">categoria</a>
<a href="https://mg.olx.com.br/belo-horizonte-e-regiao/autos-e-pecas/carros-vans-e-utilitarios/gol-2p-2001-1537919669?lis=1">anuncio</a>
<a href="/autos-e-pecas/carros-vans-e-utilitarios/civic-2018-99887766">relativo</a>
"""

ML_LISTING = """
<a href="https://www.mercadolivre.com.br/login">entrar</a>
<a href="https://lista.mercadolivre.com.br/carros">categoria</a>
<a href="https://www.mercadolivre.com.br/volkswagen-gol/p/MLB1234567890?matt_tool=1">anuncio</a>
"""

DETAIL_HTML = """
<html><head>
<meta property="og:description" content="Unico dono, revisado.">
<script type="application/ld+json">
{"@type":"Vehicle","name":"Volkswagen Gol","offers":{"price":"8000"},"vehicleModelDate":"2001"}
</script>
</head><body>
<footer>© 2026</footer>
<p>Entrada de R$ 890</p>
<h1>Volkswagen Gol Geração III 2P 2001</h1>
<p>Quilometragem 180.000 km</p>
<p>Portas 4</p>
</body></html>
"""


class ExtractListingTests(unittest.TestCase):
    def test_webmotors_catalog_keeps_price_year_and_doors(self):
        cars = ex.extract_webmotors_listings(WEBMOTORS_HTML, cidade="Belo Horizonte")
        self.assertEqual(len(cars), 1)
        car = cars[0]
        self.assertEqual(car["Valor"], "R$ 196.900")
        self.assertEqual(car["Ano"], "2025")
        ranged = ex.year_from_webmotors_url(
            "https://www.webmotors.com.br/comprar/mini/cooper/se/2-portas/2022-2023/82803932"
        )
        self.assertEqual(ranged, "2023")
        self.assertEqual(car["Portas"], "4")
        self.assertEqual(car["Localização"], "Belo Horizonte")
        self.assertNotIn("R$ 26.000", car["Valor"])

    def test_olx_links_include_state_subdomains_and_skip_categories(self):
        links = ex.extract_olx_ad_links(OLX_LISTING)
        self.assertEqual(
            links,
            [
                "https://mg.olx.com.br/belo-horizonte-e-regiao/autos-e-pecas/carros-vans-e-utilitarios/gol-2p-2001-1537919669",
                "https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/civic-2018-99887766",
            ],
        )

    def test_ml_links_keep_only_item_ids(self):
        self.assertEqual(
            ex.extract_ml_ad_links(ML_LISTING),
            ["https://www.mercadolivre.com.br/volkswagen-gol/p/MLB1234567890"],
        )

    def test_detail_page_ignores_copyright_installment_and_wrong_door_count(self):
        facts = ex.extract_listing_facts(DETAIL_HTML)
        self.assertEqual(facts["ano"], "2001")
        self.assertEqual(facts["valor"], "R$ 8.000")
        self.assertEqual(facts["quilometragem"], "180000 km")
        self.assertEqual(facts["portas"], "2")
        self.assertIn("Unico dono", facts["descricao"])

    def test_km_normalization_and_year_is_not_mileage(self):
        self.assertEqual(ex.normalize_km("180.000 km"), "180000 km")
        self.assertEqual(ex.normalize_km("55,086 km"), "55086 km")
        self.assertEqual(ex.normalize_km("2018"), "")

    def test_olx_chips_do_not_treat_the_year_as_mileage(self):
        parsed = ex.classify_detail_labels(["2018", "Flex", "80.000 km", "Manual"])
        self.assertEqual(parsed["ano"], "2018")
        self.assertEqual(parsed["km"], "80000 km")
        self.assertEqual(parsed["combustivel"], "Flex")
        self.assertEqual(parsed["cambio"], "Manual")

    def test_detail_order_does_not_swap_city_and_mileage(self):
        km, place = ex.assign_km_and_place(["Belo Horizonte - MG", "45.000 km"])
        self.assertEqual(km, "45000 km")
        self.assertEqual(place, "Belo Horizonte - MG")

    def test_title_specs_correct_a_wrong_door_count(self):
        dado = ex.apply_title_specs(
            {"Nome do Carro": "Volkswagen Gol 2P 2001", "Portas": "4", "KM": "2018"}
        )
        self.assertEqual(dado["Portas"], "2")
        self.assertEqual(dado["Ano"], "2001")
        self.assertEqual(dado["KM"], "")

    def test_installment_does_not_replace_the_asking_price(self):
        self.assertEqual(ex.choose_price_amount(["890", "45.000"]), "R$ 45.000")


if __name__ == "__main__":
    unittest.main()
