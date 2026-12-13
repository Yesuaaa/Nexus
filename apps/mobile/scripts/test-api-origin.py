import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("origin", pathlib.Path(__file__).with_name("validate-api-origin.py"))
origin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(origin)


class OriginTest(unittest.TestCase):
    def test_release_rejections(self):
        for value in ["", "$(NEXUS_API_BASE_URL)", "http://api.example.com", "https://localhost", "https://127.0.0.1", "https://10.0.2.2", "https://api.local", "https://127.1", "https://[::1]", "https://u:p@api.example.com", "https://api.example.com/api", "https://api.example.com?q=1", "https://api.example.com#f", "https://api.example.com:65536"]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                origin.validate(value)

    def test_accepted(self):
        self.assertEqual(origin.validate("https://api.example.com/"), "https://api.example.com")
        self.assertEqual(origin.validate("", True), "http://localhost:3001")


if __name__ == "__main__":
    unittest.main()
