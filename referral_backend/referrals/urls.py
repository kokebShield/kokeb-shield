from django.urls import path

from .views import ReferralCreateView, ReferralRedeemView, ReferralStatusView

urlpatterns = [
    path("referrals/", ReferralCreateView.as_view(), name="referral-create"),
    path("referrals/<str:code>/status/", ReferralStatusView.as_view(), name="referral-status"),
    path("referrals/<str:code>/redeem/", ReferralRedeemView.as_view(), name="referral-redeem"),
]
