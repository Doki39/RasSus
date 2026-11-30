import asyncio, aiohttp

URL = "https://catfact.ninja/fact"

async def get_fact(client):
    async with client.get(URL) as r:
        if r.status == 503:
            return None, "503"
        if r.status >= 400:
            return None, f"HTTP {r.status}"
        data = await r.json()
        return data["fact"], None

async def fetch_one(client, n, sem):
    wait = 0.5
    last_err = None
    for attempt in range(1, 4):
        try:
            async with sem:
                fact, err = await asyncio.wait_for(get_fact(client), timeout=2.0)
        except asyncio.TimeoutError:
            fact, err = None, "timeout"

        last_err = err
        if err is None:
            return n, attempt, fact
        if err not in ("timeout", "503"):
            return n, attempt, None

        if attempt < 3:
            await asyncio.sleep(wait)
            wait = 1.0

    return n, 3, None

async def main():
    sem = asyncio.Semaphore(3)
    async with aiohttp.ClientSession() as client:
        rows = await asyncio.gather(*[fetch_one(client, i, sem) for i in range(1, 9)])

    ok = attempts = 0
    for n, att, fact in rows:
        attempts += att
        if fact:
            ok += 1
            print(f"Request {n}: {att} — {fact}")
        else:
            print(f"Request {n}: {att} — failed")

    print(f"Fetched: {ok}, failed: {8 - ok}, attempts: {attempts}")

asyncio.run(main())