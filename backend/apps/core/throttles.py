from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle


class AuthThrottle(SimpleRateThrottle):
    """Brute-force guard for login/signup: keyed by client IP."""

    scope = "auth"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class UploadThrottle(UserRateThrottle):
    scope = "upload"


class AskThrottle(UserRateThrottle):
    scope = "ask"
