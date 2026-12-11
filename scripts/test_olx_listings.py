import json
import unittest

from olx_listings import details_from_olx_html, listings_from_olx_html, olx_cache_key


AD = {
    "listId": 99,
    "subject": "HYUNDAI HB20 1.0",
    "priceValue": "68790",
    "friendlyUrl": "https://mg.olx.com.br/belo-horizonte-e-regiao/autos-e-pecas/carros-vans-e-utilitarios/hb20-99",
    "locationDetails": {"municipality": "Belo Horizonte", "uf": "MG"},
    "properties": [
        {"name": "regdate", "value": "2022"},
        {"name": "mileage", "value": "47648"},
        {"name": "gearbox", "value": "Manual"},
    ],
    "images": [{"original": "https://img.olx.com.br/hb20.jpg"}],
}


class OlxListingsTest(unittest.TestCase):
    def test_reads_flight_payload(self):
        html = '<script>self.__next_f.push([1, %s])</script>' % json.dumps(json.dumps({"ads": [AD]}))
        cars = listings_from_olx_html(html)
        self.assertEqual(len(cars), 1)
        self.assertEqual(cars[0]["Nome do Carro"], "HYUNDAI HB20 1.0")
        self.assertEqual(cars[0]["Valor"], "R$ 68.790")
        self.assertEqual(cars[0]["KM"], "47.648 km")
        self.assertEqual(cars[0]["Ano"], "2022")
        self.assertEqual(cars[0]["Portal"], "OLX")

    def test_reads_ad_description_and_properties(self):
        html = (
            '{"description":"Único dono, revisado.","properties":'
            '[{"label":"Quilometragem","value":"47648"},{"label":"Ano","value":"2022"},'
            '{"label":"Câmbio","value":"Manual"},{"label":"Combustível","value":"Flex"},'
            '{"label":"Cor","value":"Branco"},{"label":"Portas","value":"4"},'
            '{"label":"Final de placa","value":"7"},{"label":"Opcionais","value":"Ar, direção"}]}'
        )
        details = details_from_olx_html(html)
        self.assertIn("Único dono", details["descricao"])
        self.assertEqual(details["propriedades"]["Cor"], "Branco")
        self.assertEqual(details["propriedades"]["Final de placa"], "7")
        self.assertEqual(details["propriedades"]["Opcionais"], "Ar, direção")

    def test_cache_key_matches_the_worker(self):
        self.assertEqual(
            olx_cache_key({"cidade": "bh", "modelo": "HB20", "precoMax": "90.000"}),
            "olx:belo-horizonte::hb20::90000:",
        )


if __name__ == "__main__":
    unittest.main()
