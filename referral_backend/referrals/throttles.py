from rest_framework.throttling import AnonRateThrottle


class ReferralCreateThrottle(AnonRateThrottle):
    scope = "referral_create"


class ReferralStatusThrottle(AnonRateThrottle):
    scope = "referral_status"
