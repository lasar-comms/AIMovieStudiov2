"""Refusals that the studio window and the gateway can show to the director."""

from starlette.requests import Request
from starlette.responses import JSONResponse


class StudioError(Exception):
    """A request stopped for a reason that is safe to show. Do not log `message`: it can quote the film."""

    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(code)
        self.status_code = status_code
        self.code = code
        self.message = message


async def studio_error_response(request: Request, error: StudioError) -> JSONResponse:
    # Existing clients read `detail`.
    return JSONResponse(
        {"detail": error.message, "code": error.code, "message": error.message}, status_code=error.status_code,
    )
