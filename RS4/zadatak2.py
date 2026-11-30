import asyncio, aiohttp

URL = "https://catfact.ninja/fact"

async def fetch_fact(client, n):
    async with client.get(URL) as r:
        r.raise_for_status()
        data = await r.json()
    print(f"Request {n}: length {data['length']}")
    return n, data["fact"], data["length"]

async def main():
    async with aiohttp.ClientSession() as client:
        results = await asyncio.gather(*[fetch_fact(client, i) for i in range(1, 6)])
    n, fact, length = max(results, key=lambda x: x[2])
    print(f"Longest (request {n}, length {length}):\n{fact}")

asyncio.run(main())