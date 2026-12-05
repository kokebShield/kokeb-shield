from django.core.management.base import BaseCommand

from referrals.models import Referral


class Command(BaseCommand):
    help = "Deletes all expired Referral records (safe for cron execution)."

    def handle(self, *args, **options) -> None:
        deleted = Referral.purge_expired()
        self.stdout.write(f"Purged {deleted} expired referral(s).")
