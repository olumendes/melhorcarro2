import unittest

import filter_urls as urls


class FilterUrlTests(unittest.TestCase):
    def test_webmotors_keeps_belo_horizonte_in_the_path(self):
        path, estado = urls.webmotors_location("mg-belo-horizonte", "belo-horizonte")
        self.assertEqual(path, "mg-belo-horizonte")
        self.assertEqual(estado, "Minas Gerais-Belo Horizonte")

    def test_olx_default_region_is_unchanged(self):
        self.assertEqual(
            urls.olx_location_suffix("belo-horizonte", "mg-belo-horizonte"),
            "estado-mg/belo-horizonte-e-regiao",
        )
        self.assertEqual(
            urls.olx_location_suffix("Contagem", "mg-contagem"),
            "estado-mg/belo-horizonte-e-regiao/grande-belo-horizonte/contagem",
        )

    def test_olx_other_state_is_not_forced_into_minas(self):
        self.assertEqual(
            urls.olx_location_suffix("São Paulo", "sp-sao-paulo"),
            "estado-sp/sao-paulo-e-regiao",
        )

    def test_mercado_livre_year_uses_the_maximum(self):
        tokens = urls.mercado_livre_ranges(
            {"ano_min": 2014, "ano_max": 2026, "preco_min": 0, "preco_max": "20.000"},
            current_year=2026,
        )["tokens"]
        self.assertIn("_YearRange_2014-2026", tokens)
        self.assertNotIn("_YearRange_2014-0", tokens)
        self.assertIn("_PriceRange_0-20000", tokens)

    def test_mercado_livre_minimum_price_is_not_a_single_price(self):
        tokens = urls.mercado_livre_ranges(
            {"preco_min": "50.000", "ano_min": "2014"},
            current_year=2026,
        )["tokens"]
        self.assertIn("_PriceRange_50000-99999999", tokens)
        self.assertNotIn("_PriceRange_50000-50000", tokens)
        self.assertIn("_YearRange_2014-2026", tokens)

    def test_location_fields_follow_the_typed_city(self):
        fields = urls.location_fields("Contagem")
        self.assertEqual(fields["cidadeUf"], "mg-contagem")
        self.assertEqual(fields["cidade_codigo"], "2922")
        sao = urls.location_fields("São Paulo")
        self.assertEqual(sao["cidadeUf"], "sp-sao-paulo")


if __name__ == "__main__":
    unittest.main()
