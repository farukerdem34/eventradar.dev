import re

from ..utils.location import search_key as _search_key

ONLINE_VALUES = {
    "online",
    "online etkinlik",
    "çevrimiçi",
    "cevrimici",
    "remote",
    "uzaktan",
}

CITY_NAMES = {
    "istanbul": "İstanbul",
    "ankara": "Ankara",
    "izmir": "İzmir",
    "adana": "Adana",
    "antalya": "Antalya",
    "bursa": "Bursa",
    "eskisehir": "Eskişehir",
    "elazig": "Elazığ",
    "kocaeli": "Kocaeli",
}


def normalize_location(value: str | None) -> str | None:
    if not value or not value.strip() or value.strip() == "-":
        return None

    cleaned = re.sub(r"\s+", " ", value).strip()
    key = _search_key(cleaned)

    # Check if location contains an online keyword (e.g., "Online (Zoom)", "Çevrimiçi - Teams")
    online_keys = {_search_key(item) for item in ONLINE_VALUES}
    if key in online_keys:
        return "Online"
    # Check if the location starts with an online keyword followed by separator
    for online_key in online_keys:
        if key.startswith(online_key) and len(key) > len(online_key):
            remainder = key[len(online_key):].lstrip()
            if remainder and remainder[0] in "(-/–—":
                return "Online"

    if key in CITY_NAMES:
        return CITY_NAMES[key]
    return cleaned
