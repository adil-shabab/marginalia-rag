from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core.throttles import AuthThrottle

from .serializers import LoginSerializer, SignupSerializer, UserSerializer, tokens_for


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def signup(request):
    s = SignupSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    user = s.save()
    return Response({"user": UserSerializer(user).data, "tokens": tokens_for(user)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def login(request):
    s = LoginSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    user = s.validated_data["user"]
    return Response({"user": UserSerializer(user).data, "tokens": tokens_for(user)})


@api_view(["GET", "PATCH", "DELETE"])
def me(request):
    if request.method == "GET":
        return Response(UserSerializer(request.user).data)
    if request.method == "PATCH":
        s = UserSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)
    # DELETE: remove the account and everything derived from it.
    from apps.documents.services import delete_all_user_data

    delete_all_user_data(request.user)
    request.user.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
