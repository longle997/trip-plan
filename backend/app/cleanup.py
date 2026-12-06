"""Run a trusted storage cleanup worker as a separate long-lived process."""
import os
import time
import httpx
import psycopg
from .storage import StorageService


def main():
    required = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET', 'API_PUBLIC_URL', 'UPLOAD_TICKET_SECRET']
    if any(not os.getenv(key) for key in required):
        raise SystemExit('Storage worker configuration is incomplete')
    with httpx.Client() as client:
        service = StorageService(lambda: psycopg.connect(os.environ['DATABASE_URL']), client,
            supabase_url=os.environ['SUPABASE_URL'], service_key=os.environ['SUPABASE_SECRET_KEY'],
            bucket=os.environ['SUPABASE_STORAGE_BUCKET'], api_url=os.environ['API_PUBLIC_URL'],
            ticket_secret=os.environ['UPLOAD_TICKET_SECRET'].encode('utf-8'))
        while True:
            try:
                service.queue_abandoned_asset()
                for _ in range(25):
                    if not service.cleanup_next(): break
            except Exception:
                # Never print credentials, object keys, or upstream responses.
                print('Storage cleanup failed; will retry', flush=True)
            time.sleep(30)


if __name__ == '__main__':
    main()
