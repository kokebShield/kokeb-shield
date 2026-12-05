import logging
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from referrals.logging_utils import PrivacyRedactFilter
from referrals.models import CODE_ALPHABET, Institution, Referral


@pytest.fixture(autouse=True)
def clear_drf_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_code_generation_uniqueness_and_alphabet():
    codes = set()
    for _ in range(100):
        ref = Referral.objects.create(consented_fields={"need_type": "counseling"})
        assert len(ref.code) == 8
        assert set(ref.code).issubset(set(CODE_ALPHABET))
        for forbidden in ("0", "O", "1", "I", "L"):
            assert forbidden not in ref.code
        assert ref.code not in codes
        codes.add(ref.code)


@pytest.mark.django_db
def test_create_returns_only_code_and_expires_at_and_enforces_whitelist():
    client = APIClient()

    # Unknown key rejected
    bad_key = client.post(
        "/api/referrals/",
        {"consented_fields": {"full_name": "Abebe", "need_type": "counseling"}},
        format="json",
    )
    assert bad_key.status_code == 400

    # Invalid value rejected
    bad_val = client.post(
        "/api/referrals/",
        {"consented_fields": {"need_type": "invalid_option"}},
        format="json",
    )
    assert bad_val.status_code == 400

    # Valid whitelisted payload
    ok = client.post(
        "/api/referrals/",
        {
            "consented_fields": {
                "need_type": "medical_72h",
                "subcity": "bole",
                "preferred_language": "am",
                "contact_method": "in_person",
            }
        },
        format="json",
    )
    assert ok.status_code == 201
    assert set(ok.data.keys()) == {"code", "expires_at"}


@pytest.mark.django_db
def test_expired_and_unknown_codes_return_identical_404_and_status_is_minimal():
    client = APIClient()

    unknown_resp = client.get("/api/referrals/ZZZZ9999/status/")
    assert unknown_resp.status_code == 404

    expired = Referral.objects.create(
        consented_fields={"need_type": "shelter"},
        expires_at=timezone.now() - timedelta(minutes=5),
    )
    expired_code = expired.code

    expired_resp = client.get(f"/api/referrals/{expired_code}/status/")
    assert expired_resp.status_code == 404
    assert expired_resp.json() == unknown_resp.json()
    assert not Referral.objects.filter(code=expired_code).exists()

    # Active referral returns ONLY {status, expires_at}
    active = Referral.objects.create(consented_fields={"need_type": "legal_aid"})
    status_resp = client.get(f"/api/referrals/{active.code}/status/")
    assert status_resp.status_code == 200
    assert set(status_resp.json().keys()) == {"status", "expires_at"}
    assert status_resp.json()["status"] == "PENDING"


@pytest.mark.django_db
def test_forward_only_transitions_and_wrong_institution_rejected():
    call_command("seed_demo_institutions")
    inst1, inst2 = list(Institution.objects.order_by("id")[:2])
    token1 = Token.objects.get(user=inst1.user).key
    token2 = Token.objects.get(user=inst2.user).key

    anon_client = APIClient()
    client1 = APIClient()
    client1.credentials(HTTP_AUTHORIZATION=f"Token {token1}")
    client2 = APIClient()
    client2.credentials(HTTP_AUTHORIZATION=f"Token {token2}")

    referral = Referral.objects.create(
        consented_fields={"need_type": "medical_72h", "preferred_language": "am"}
    )

    # Unauthenticated redeem rejected
    assert anon_client.post(f"/api/referrals/{referral.code}/redeem/").status_code == 401

    # Unredeemed status update rejected
    assert (
        client1.patch(
            f"/api/referrals/{referral.code}/status/",
            {"status": "ACCEPTED"},
            format="json",
        ).status_code
        == 403
    )

    # Redeem binds inst1 and transitions PENDING -> RECEIVED
    redeem_resp = client1.post(f"/api/referrals/{referral.code}/redeem/")
    assert redeem_resp.status_code == 200
    assert redeem_resp.json()["status"] == "RECEIVED"
    assert redeem_resp.json()["consented_fields"] == {
        "need_type": "medical_72h",
        "preferred_language": "am",
    }

    # Different institution cannot re-redeem or update
    assert client2.post(f"/api/referrals/{referral.code}/redeem/").status_code == 403
    assert (
        client2.patch(
            f"/api/referrals/{referral.code}/status/",
            {"status": "ACCEPTED"},
            format="json",
        ).status_code
        == 403
    )

    # Skipping RECEIVED -> APPOINTMENT_SET rejected
    skip_resp = client1.patch(
        f"/api/referrals/{referral.code}/status/",
        {"status": "APPOINTMENT_SET"},
        format="json",
    )
    assert skip_resp.status_code == 400

    # Valid forward transitions: RECEIVED -> ACCEPTED -> APPOINTMENT_SET
    accept_resp = client1.patch(
        f"/api/referrals/{referral.code}/status/",
        {"status": "ACCEPTED"},
        format="json",
    )
    assert accept_resp.status_code == 200
    assert accept_resp.json()["status"] == "ACCEPTED"

    # Backward / repeat transition rejected
    repeat_resp = client1.patch(
        f"/api/referrals/{referral.code}/status/",
        {"status": "ACCEPTED"},
        format="json",
    )
    assert repeat_resp.status_code == 400

    appt_resp = client1.patch(
        f"/api/referrals/{referral.code}/status/",
        {"status": "APPOINTMENT_SET"},
        format="json",
    )
    assert appt_resp.status_code == 200
    assert appt_resp.json()["status"] == "APPOINTMENT_SET"


@pytest.mark.django_db
def test_purge_expired_referrals_command():
    active = Referral.objects.create(consented_fields={"need_type": "counseling"})
    expired = Referral.objects.create(
        consented_fields={"need_type": "shelter"},
        expires_at=timezone.now() - timedelta(hours=1),
    )

    call_command("purge_expired_referrals")
    assert Referral.objects.filter(pk=active.pk).exists()
    assert not Referral.objects.filter(pk=expired.pk).exists()


@pytest.mark.django_db
def test_status_endpoint_is_throttled():
    client = APIClient()
    ref = Referral.objects.create(consented_fields={"need_type": "counseling"})

    for _ in range(10):
        resp = client.get(f"/api/referrals/{ref.code}/status/")
        assert resp.status_code == 200

    throttled = client.get(f"/api/referrals/{ref.code}/status/")
    assert throttled.status_code == 429


def test_privacy_log_filter_redacts_codes_and_ips():
    flt = PrivacyRedactFilter()
    record = logging.LogRecord(
        name="referrals",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="GET /api/referrals/AB23CD45/status/ from 192.168.1.42",
        args=(),
        exc_info=None,
    )
    flt.filter(record)
    assert "AB23CD45" not in record.msg
    assert "192.168.1.42" not in record.msg
    assert "/api/referrals/<redacted>" in record.msg
