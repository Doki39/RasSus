import asyncio, time

async def send_request(camera_id, duration):
    print(f"Camera {camera_id}: request")
    await asyncio.sleep(duration)
    print(f"Camera {camera_id}: response")
    return camera_id

async def main():
    t1 = time.perf_counter()
    seq = []
    for cid, sec in [(1, 3), (2, 1), (3, 2)]:
        seq.append(await send_request(cid, sec))
    t2 = time.perf_counter()
    print(f"Sequential {seq}: {t2 - t1:.2f} s")

    t3 = time.perf_counter()
    conc = await asyncio.gather(send_request(1, 3), send_request(2, 1), send_request(3, 2))
    t4 = time.perf_counter()
    print(f"Concurrent {list(conc)}: {t4 - t3:.2f} s")

asyncio.run(main())