from rest_framework import serializers

from .models import Referral

CONSENTED_FIELDS_WHITELIST: dict[str, set[str]] = {
    "need_type": {
        "medical_72h",
        "counseling",
        "shelter",
        "legal_aid",
        "safety_planning",
    },
    "subcity": {
        "addis_ketema",
        "akaki_kality",
        "arada",
        "bole",
        "gullele",
        "kirkos",
        "kolfe_keranio",
        "lemi_kura",
        "lideta",
        "nifas_silk_lafto",
        "yeka",
        "adama",
        "hawassa",
        "bahir_dar",
        "other",
    },
    "preferred_language": {"am", "om", "ti", "en"},
    "contact_method": {"none", "in_person", "phone_call", "sms", "trusted_person"},
}


class ReferralCreateRequestSerializer(serializers.Serializer):
    consented_fields = serializers.DictField(
        child=serializers.CharField(max_length=64),
        allow_empty=True,
    )

    def validate_consented_fields(self, value: dict[str, str]) -> dict[str, str]:
        if not isinstance(value, dict):
            raise serializers.ValidationError("consented_fields must be a JSON object.")

        unknown_keys = sorted(set(value.keys()) - set(CONSENTED_FIELDS_WHITELIST.keys()))
        if unknown_keys:
            raise serializers.ValidationError(
                f"Unsupported consented field(s): {', '.join(unknown_keys)}."
            )

        cleaned: dict[str, str] = {}
        for key, raw_val in value.items():
            allowed_values = CONSENTED_FIELDS_WHITELIST[key]
            if not isinstance(raw_val, str) or raw_val not in allowed_values:
                raise serializers.ValidationError(
                    f"Invalid value for '{key}'. Allowed values: {', '.join(sorted(allowed_values))}."
                )
            cleaned[key] = raw_val
        return cleaned


class ReferralCreateResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Referral
        fields = ["code", "expires_at"]
        read_only_fields = ["code", "expires_at"]


class ReferralPublicStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Referral
        fields = ["status", "expires_at"]
        read_only_fields = ["status", "expires_at"]


class ReferralRedeemResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Referral
        fields = ["code", "status", "consented_fields", "expires_at"]
        read_only_fields = ["code", "status", "consented_fields", "expires_at"]


class ReferralStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            Referral.Status.ACCEPTED,
            Referral.Status.APPOINTMENT_SET,
        ]
    )
