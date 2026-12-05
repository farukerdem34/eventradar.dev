from importlib import import_module

_EXPORTS = {
    "EventService": ("event_service", "EventService"),
    "AnnouncementService": ("announcement_service", "AnnouncementService"),
    "SuggestionService": ("suggestion_service", "SuggestionService"),
    "EventRequestService": ("event_request_service", "EventRequestService"),
    "AuthService": ("auth_service", "AuthService"),
}

__all__ = list(_EXPORTS)


def __getattr__(name: str):
    try:
        module_name, attr_name = _EXPORTS[name]
    except KeyError as exc:
        raise AttributeError(name) from exc
    return getattr(import_module(f"{__name__}.{module_name}"), attr_name)
