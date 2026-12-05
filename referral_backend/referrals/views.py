from django.db import transaction
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Referral
from .permissions import IsInstitution
from .serializers import (
    ReferralCreateRequestSerializer,
    ReferralCreateResponseSerializer,
    ReferralPublicStatusSerializer,
    ReferralRedeemResponseSerializer,
    ReferralStatusUpdateSerializer,
)
from .throttles import ReferralCreateThrottle, ReferralStatusThrottle

NOT_FOUND_BODY = {"detail": "Referral not found."}


def _get_active_referral_or_404(code: str) -> Referral | None:
    """Purges expired records first, then returns an active Referral or None."""
    Referral.purge_expired()
    return Referral.objects.select_related("institution").filter(code=code.strip().upper()).first()


class ReferralCreateView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ReferralCreateThrottle]

    @extend_schema(
        request=ReferralCreateRequestSerializer,
        responses={201: ReferralCreateResponseSerializer},
        summary="Create an anonymous referral code",
        description="Creates an anonymous referral with only whitelisted consented fields. Returns code and expires_at.",
    )
    def post(self, request):
        Referral.purge_expired()
        serializer = ReferralCreateRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        referral = Referral.objects.create(
            consented_fields=serializer.validated_data["consented_fields"],
        )
        out = ReferralCreateResponseSerializer(referral)
        return Response(out.data, status=status.HTTP_201_CREATED)


class ReferralStatusView(APIView):
    def get_permissions(self):
        if self.request.method == "PATCH":
            return [IsInstitution()]
        return [AllowAny()]

    def get_throttles(self):
        if self.request.method == "GET":
            return [ReferralStatusThrottle()]
        return []

    @extend_schema(
        responses={
            200: ReferralPublicStatusSerializer,
            404: OpenApiResponse(description="Referral not found (unknown, expired, or deleted)."),
        },
        summary="Check public referral status",
        description="Returns only status and expires_at. Unknown, expired, and deleted codes return the same 404 body.",
    )
    def get(self, request, code: str):
        referral = _get_active_referral_or_404(code)
        if referral is None:
            return Response(NOT_FOUND_BODY, status=status.HTTP_404_NOT_FOUND)
        out = ReferralPublicStatusSerializer(referral)
        return Response(out.data, status=status.HTTP_200_OK)

    @extend_schema(
        request=ReferralStatusUpdateSerializer,
        responses={
            200: ReferralPublicStatusSerializer,
            400: OpenApiResponse(description="Invalid forward status transition."),
            403: OpenApiResponse(description="Wrong institution or unredeemed referral."),
            404: OpenApiResponse(description="Referral not found (unknown, expired, or deleted)."),
        },
        summary="Advance referral status (institution only)",
        description="Allows only forward transitions RECEIVED -> ACCEPTED -> APPOINTMENT_SET by the bound institution.",
    )
    def patch(self, request, code: str):
        with transaction.atomic():
            referral = _get_active_referral_or_404(code)
            if referral is None:
                return Response(NOT_FOUND_BODY, status=status.HTTP_404_NOT_FOUND)

            institution = request.user.institution
            if referral.institution_id != institution.id:
                return Response(
                    {"detail": "You do not have permission to update this referral."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            serializer = ReferralStatusUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            next_status = serializer.validated_data["status"]

            if not referral.can_transition_to(next_status):
                return Response(
                    {
                        "detail": (
                            f"Invalid transition from {referral.status} to {next_status}. "
                            "Allowed forward transitions: RECEIVED -> ACCEPTED -> APPOINTMENT_SET."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            referral.status = next_status
            referral.save(update_fields=["status"])
            out = ReferralPublicStatusSerializer(referral)
            return Response(out.data, status=status.HTTP_200_OK)


class ReferralRedeemView(APIView):
    permission_classes = [IsInstitution]

    @extend_schema(
        request=None,
        responses={
            200: ReferralRedeemResponseSerializer,
            403: OpenApiResponse(description="Referral already bound to a different institution."),
            404: OpenApiResponse(description="Referral not found (unknown, expired, or deleted)."),
        },
        summary="Redeem a referral code (institution only)",
        description="Binds the referral to the authenticated institution, sets status to RECEIVED, and returns consented_fields.",
    )
    def post(self, request, code: str):
        with transaction.atomic():
            referral = _get_active_referral_or_404(code)
            if referral is None:
                return Response(NOT_FOUND_BODY, status=status.HTTP_404_NOT_FOUND)

            institution = request.user.institution
            if referral.institution_id is not None and referral.institution_id != institution.id:
                return Response(
                    {"detail": "Referral has already been claimed by another institution."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if referral.institution_id is None:
                referral.institution = institution
                if referral.status == Referral.Status.PENDING:
                    referral.status = Referral.Status.RECEIVED
                referral.save(update_fields=["institution", "status"])

            out = ReferralRedeemResponseSerializer(referral)
            return Response(out.data, status=status.HTTP_200_OK)
