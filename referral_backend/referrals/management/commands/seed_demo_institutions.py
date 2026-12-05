from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from rest_framework.authtoken.models import Token

from referrals.models import Institution

DEMO_INSTITUTIONS = [
    {
        "username": "demo_osc_gandhi",
        "name": "Sample One-Stop Centre (Addis Ababa)",
        "city": "Addis Ababa",
        "token": "demo-token-osc-addis-0001",
    },
    {
        "username": "demo_legal_ewla",
        "name": "Sample Legal Aid Desk (National)",
        "city": "Addis Ababa",
        "token": "demo-token-legal-ewla-0002",
    },
    {
        "username": "demo_shelter_awsad",
        "name": "Sample Safe House (Adama)",
        "city": "Adama",
        "token": "demo-token-shelter-adama-0003",
    },
]


class Command(BaseCommand):
    help = "Seeds 3 synthetic demo institutions and DRF auth tokens."

    def handle(self, *args, **options) -> None:
        User = get_user_model()
        for entry in DEMO_INSTITUTIONS:
            user, _ = User.objects.get_or_create(
                username=entry["username"],
                defaults={"is_active": True},
            )
            if not user.has_usable_password():
                user.set_unusable_password()
                user.save(update_fields=["password"])

            institution, _ = Institution.objects.get_or_create(
                user=user,
                defaults={
                    "name": entry["name"],
                    "city": entry["city"],
                    "is_synthetic": True,
                },
            )

            token, _ = Token.objects.get_or_create(
                user=user,
                defaults={"key": entry["token"]},
            )

            self.stdout.write(f"Seeded {institution.name} | Token: {token.key}")
