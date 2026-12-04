import os
import sys
import logging
from datetime import datetime

# Proje kökünü path'e ekle
current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.abspath(os.path.join(current_dir, os.pardir))
sys.path.insert(0, project_root)

# Standalone scraper does not serve HTTP/admin auth; allow booting with only DATABASE_URL.
os.environ.setdefault("ALLOW_INSECURE_DEFAULTS", "true")

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)

from app.services.event_ingestion import build_event_ingestion
from app.services.scrape_run import build_scrape_run_coordinator
from app.services.source_catalog import get_source


def run_scraper_and_save_to_db(source: str = "all"):
    """Scraper'ları çalıştır ve kaydet (varsayılan: all)"""
    logging.info(f"=== Scraping Başladı ({source}): {datetime.now():%Y-%m-%d %H:%M:%S} ===")
    ingestion = build_event_ingestion()

    # Önce geçmiş etkinlikleri deaktive et
    logging.info("--- Geçmiş Etkinlikler Kontrol Ediliyor ---")
    deactivated = ingestion.deactivate_past()
    if deactivated > 0:
        logging.info(f"✓ {deactivated} geçmiş etkinlik deaktive edildi")
    else:
        logging.info("✓ Deaktive edilecek geçmiş etkinlik yok")

    coordinator = build_scrape_run_coordinator()
    if source.casefold() == "all":
        results = coordinator.run_all()
    else:
        definition = get_source(source)
        if not definition:
            raise ValueError(f"Bilinmeyen scraper kaynağı: {source}")
        results = [coordinator.run(definition)]

    for result in results:
        if result.status == "success":
            logging.info(
                "✓ %s: fetched=%d new=%d updated=%d failed=%d deactivated=%d",
                result.source,
                result.fetched,
                result.new,
                result.updated,
                result.failed,
                result.deactivated,
            )
        else:
            logging.error("✗ %s: %s", result.source, result.error)

    # Scraper kaynakları geçmiş tarihli kayıtları hâlâ döndürebilir. Kayıt
    # işleminden sonra tekrar temizleyerek bu etkinliklerin aktif kalmasını önle.
    deactivated_after_scrape = ingestion.deactivate_past()
    if deactivated_after_scrape > 0:
        logging.info(
            f"✓ Tarama sonrası {deactivated_after_scrape} geçmiş etkinlik deaktive edildi"
        )

    logging.info(f"=== Scraping Bitti: {datetime.now():%Y-%m-%d %H:%M:%S} ===")


if __name__ == "__main__":
    selected_source = sys.argv[1] if len(sys.argv) > 1 else os.getenv("SCRAPE_SOURCE", "all")
    run_scraper_and_save_to_db(selected_source)
