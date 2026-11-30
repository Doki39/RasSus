import asyncio

CAMERAS = {
    1: (0.2, 48),
    2: (2.0, 65),
    3: (0.1, "error"),
    4: (0.4, 52),
}

async def fetch_speed(camera_id):
    delay, value = CAMERAS[camera_id]
    await asyncio.sleep(delay)
    if value == "error":
        raise ConnectionError()
    return value

async def read_camera(camera_id):
    try:
        speed = await asyncio.wait_for(fetch_speed(camera_id), timeout=1.0)
        print(f"Camera {camera_id}: {speed} km/h")
        return speed
    except asyncio.TimeoutError:
        print(f"Camera {camera_id}: timeout")
    except ConnectionError:
        print(f"Camera {camera_id}: ConnectionError")
    return None

async def main():
    speeds = await asyncio.gather(*[read_camera(i) for i in range(1, 5)])
    ok = [s for s in speeds if s is not None]
    if ok:
        print(f"Average: {sum(ok) / len(ok):.0f} km/h")

asyncio.run(main())