import asyncio

async def fetch_speed(seconds):
    await asyncio.sleep(seconds)
    return 54

async def fetch_with_retry(times):
    delay = 0.5
    for attempt, sec in enumerate(times, 1):
        print(f"Attempt {attempt}")
        try:
            speed = await asyncio.wait_for(fetch_speed(sec), timeout=0.3)
            print(f"Success: {speed} km/h")
            return
        except asyncio.TimeoutError:
            print("Timeout")
            if attempt == len(times):
                print("Failed")
                return
            await asyncio.sleep(delay)
            delay *= 2

async def main():
    print("Case 1:")
    await fetch_with_retry([0.8, 0.6, 0.1])
    print("Case 2:")
    await fetch_with_retry([0.8, 0.6, 0.8])

asyncio.run(main())