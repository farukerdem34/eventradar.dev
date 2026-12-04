from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor
import threading
from typing import TypeVar

import requests

_ORIG_REQUESTS_GET = requests.get
_thread_local = threading.local()

T = TypeVar("T")
R = TypeVar("R")


def get_session() -> requests.Session:
    """Return a thread-local requests.Session for TCP/TLS connection reuse."""
    session = getattr(_thread_local, "session", None)
    if session is None:
        session = requests.Session()
        _thread_local.session = session
    return session


def is_mocked_getter(getter: Callable[..., requests.Response] | None) -> bool:
    """Return True when a caller's requests.get has been monkeypatched."""
    return getter is not None and getter is not _ORIG_REQUESTS_GET


def http_get(
    url: str,
    *,
    getter: Callable[..., requests.Response] | None = None,
    **kwargs,
) -> requests.Response:
    """Perform a GET using a pooled Session unless requests.get is mocked."""
    if is_mocked_getter(getter):
        assert getter is not None
        return getter(url, **kwargs)
    return get_session().get(url, **kwargs)


def map_concurrent(
    fn: Callable[[T], R],
    items: Iterable[T],
    *,
    max_workers: int = 8,
    sequential: bool = False,
) -> list[R]:
    """Apply fn to items concurrently while preserving input order."""
    item_list = list(items)
    if not item_list:
        return []
    if sequential or len(item_list) == 1 or max_workers <= 1:
        return [fn(item) for item in item_list]
    workers = min(max_workers, len(item_list))
    with ThreadPoolExecutor(max_workers=workers) as executor:
        return list(executor.map(fn, item_list))
