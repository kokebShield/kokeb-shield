import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

# Unambiguous 8-char alphabet: excludes 0, O, 1, I, L
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_LENGTH = 8
REFERRAL_TTL_HOURS = 24


def generate_referral_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


class Institution(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="institution",
    )
    name = models.CharField(max_length=120, unique=True)
    city = models.CharField(max_length=80, blank=True, default="")
    is_synthetic = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.name


class Referral(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        RECEIVED = "RECEIVED", "Received"
        ACCEPTED = "ACCEPTED", "Accepted"
        APPOINTMENT_SET = "APPOINTMENT_SET", "Appointment Set"

    ALLOWED_FORWARD_TRANSITIONS = {
        Status.RECEIVED: Status.ACCEPTED,
        Status.ACCEPTED: Status.APPOINTMENT_SET,
    }

    code = models.CharField(max_length=CODE_LENGTH, unique=True, db_index=True)
    consented_fields = models.JSONField(default=dict)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    institution = models.ForeignKey(
        Institution,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="referrals",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    expires_at = models.DateTimeField(db_index=True)

    def save(self, *args, **kwargs) -> None:
        if not self.code:
            self.code = self.generate_unique_code()
        if not self.expires_at:
            base_time = self.created_at or timezone.now()
            self.expires_at = base_time + timedelta(hours=REFERRAL_TTL_HOURS)
        super().save(*args, **kwargs)

    @classmethod
    def generate_unique_code(cls, max_attempts: int = 16) -> str:
        for _ in range(max_attempts):
            candidate = generate_referral_code()
            if not cls.objects.filter(code=candidate).exists():
                return candidate
        raise RuntimeError("Unable to generate a unique referral code.")

    @classmethod
    def purge_expired(cls) -> int:
        deleted_count, _ = cls.objects.filter(expires_at__lte=timezone.now()).delete()
        return deleted_count

    @property
    def is_expired(self) -> bool:
        return self.expires_at <= timezone.now()

    def can_transition_to(self, next_status: str) -> bool:
        return self.ALLOWED_FORWARD_TRANSITIONS.get(self.status) == next_status

    def __str__(self) -> str:
        return f"Referral({self.status})"
