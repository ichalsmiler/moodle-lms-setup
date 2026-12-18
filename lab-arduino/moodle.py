"""Panggilan ke Moodle (lmsnew) lewat Web Services REST, layanan "kka"."""

import requests


class MoodleError(Exception):
    """Kesalahan dari Moodle. errorcode berisi kode Moodle (misalnya invalidtoken)."""

    def __init__(self, message, errorcode=""):
        super().__init__(message)
        self.errorcode = errorcode


class Moodle:
    def __init__(self, base_url, service="kka", timeout=20):
        self.base = base_url.rstrip("/")
        self.service = service
        self.timeout = timeout
        self.http = requests.Session()

    def login(self, username, password):
        """Tukar username/password menjadi token. Password tidak disimpan."""
        try:
            r = self.http.post(
                f"{self.base}/login/token.php",
                data={"username": username, "password": password, "service": self.service},
                timeout=self.timeout,
            )
            data = r.json()
        except (requests.RequestException, ValueError) as e:
            raise MoodleError("LMS tidak bisa dihubungi. Coba lagi sebentar.", "network") from e
        if "token" not in data:
            code = data.get("errorcode", "")
            if code == "invalidlogin":
                raise MoodleError("Username atau password tidak cocok dengan akun LMS.", code)
            raise MoodleError(data.get("error") or "Gagal masuk ke LMS.", code)
        return data["token"]

    def call(self, token, function, **params):
        payload = {"wstoken": token, "wsfunction": function, "moodlewsrestformat": "json"}
        for key, value in params.items():
            if isinstance(value, bool):
                value = 1 if value else 0
            payload[key] = value
        try:
            r = self.http.post(f"{self.base}/webservice/rest/server.php", data=payload, timeout=self.timeout)
            data = r.json()
        except (requests.RequestException, ValueError) as e:
            raise MoodleError("LMS tidak bisa dihubungi. Coba lagi sebentar.", "network") from e
        if isinstance(data, dict) and "exception" in data:
            raise MoodleError(data.get("message", "Kesalahan dari LMS."), data.get("errorcode", ""))
        return data
