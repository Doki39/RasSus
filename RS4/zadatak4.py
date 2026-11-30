import asyncio, time

async def handle_request(n, sem, stats):
    async with sem:
        stats["active"] += 1
        stats["max"] = max(stats["max"], stats["active"])
        await asyncio.sleep(1)
        stats["active"] -= 1

async def run(limit):
    sem = asyncio.Semaphore(limit)
    stats = {"active": 0, "max": 0}
    t1 = time.perf_counter()
    await asyncio.gather(*[handle_request(i, sem, stats) for i in range(1, 9)])
    t2 = time.perf_counter()
    print(f"Limit {limit}: max active {stats['max']}, time {t2 - t1:.2f} s")

async def main():
    await run(3)
    await run(4)

asyncio.run(main())