from rest_framework.permissions import BasePermission


class IsInstitution(BasePermission):
    """Allows access only to authenticated synthetic institution accounts."""

    message = "Institution authentication required."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return hasattr(user, "institution") and user.institution is not None
