from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Callable, Iterable, Optional, TypeVar

T = TypeVar("T")
R = TypeVar("R")


def map_parallel(
    fn: Callable[[T], R],
    items: Iterable[T],
    *,
    thread_name_prefix: str = "worker",
    max_workers: int | None = None,
    on_done: Optional[Callable[[int, int], None]] = None,
) -> list[tuple[T, R | None, Exception | None]]:
    """
    Run *fn* over *items* in a thread pool, preserving input order.

    A failing item does not abort the batch: it comes back as
    ``(item, None, exception)`` so the caller decides what to do with it.

    :param on_done: Called as ``(completed, total)`` each time an item
                    finishes, from whichever worker thread finished it.
                    Must be cheap and thread-safe.
    :return: One ``(item, result, error)`` triple per item, in input order.
    """
    items = list(items)
    if not items:
        return []

    outcomes: dict[int, tuple[R | None, Exception | None]] = {}

    with ThreadPoolExecutor(
        max_workers=max_workers,
        thread_name_prefix=thread_name_prefix,
    ) as pool:
        futures = {pool.submit(fn, item): index for index, item in enumerate(items)}

        # Collected as they land rather than after the pool drains: waiting for
        # the `with` block to exit means every task is already finished, so a
        # progress callback fired afterwards reports 0% for the whole run and
        # then jumps to 100%.
        for completed, future in enumerate(as_completed(futures), start=1):
            index = futures[future]
            try:
                outcomes[index] = (future.result(), None)
            except Exception as exc:  # noqa: BLE001 - reported back to the caller
                outcomes[index] = (None, exc)
            if on_done is not None:
                on_done(completed, len(items))

    return [(item, *outcomes[index]) for index, item in enumerate(items)]
