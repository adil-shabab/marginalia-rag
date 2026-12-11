from rest_framework.views import exception_handler


def handler(exc, context):
    """Consistent error shape: {"error": {"code", "message", "fields"?}}."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    code = getattr(exc, "default_code", "error")
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        body = {"code": getattr(data["detail"], "code", code), "message": str(data["detail"])}
    else:
        body = {"code": "invalid", "message": "Please check the highlighted fields.", "fields": data}
    if response.status_code == 429:
        wait = getattr(exc, "wait", None)
        body["code"] = "rate_limited"
        body["message"] = f"Too many requests. Try again in {int(wait or 1)}s."
        body["retry_after"] = int(wait or 1)
    response.data = {"error": body}
    return response
