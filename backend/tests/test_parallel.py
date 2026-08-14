"""map_parallel: order, partial failure, and progress reporting."""

from __future__ import annotations

import threading

from benchmark_generator.util import map_parallel


def test_preserves_input_order_regardless_of_completion_order():
    # The last item finishes first; results must still come back in input order.
    gate = threading.Event()

    def work(item: int) -> int:
        if item == 0:
            gate.wait(timeout=2)
        else:
            gate.set()
        return item * 10

    outcomes = map_parallel(work, [0, 1], max_workers=2)

    assert [item for item, _, _ in outcomes] == [0, 1]
    assert [result for _, result, _ in outcomes] == [0, 10]


def test_a_failing_item_does_not_abort_the_batch():
    def work(item: int) -> int:
        if item == 2:
            raise ValueError("boom")
        return item

    outcomes = map_parallel(work, [1, 2, 3])

    assert [error is None for _, _, error in outcomes] == [True, False, True]
    assert isinstance(outcomes[1][2], ValueError)


def test_progress_is_reported_as_work_completes():
    """Regression: progress used to be collected after the pool drained, so a
    caller polling a job saw 0/0 for the entire run and then N/N at the end."""
    seen: list[tuple[int, int]] = []
    lock = threading.Lock()
    started = threading.Event()

    def record(done: int, total: int) -> None:
        with lock:
            seen.append((done, total))

    def work(item: int) -> int:
        # The first item blocks until at least one callback has already fired,
        # which can only happen if reporting is not deferred to the end.
        if item == 0:
            started.wait(timeout=2)
        else:
            started.set()
        return item

    map_parallel(work, [0, 1, 2], max_workers=3, on_done=record)

    assert [done for done, _ in seen] == [1, 2, 3]
    assert {total for _, total in seen} == {3}


def test_empty_input_skips_the_pool_entirely():
    calls: list[tuple[int, int]] = []

    assert map_parallel(lambda x: x, [], on_done=lambda d, t: calls.append((d, t))) == []
    assert calls == []
