# PraniSheba API notes

These endpoints belong to the PraniSheba service. They are separate from the CattlePrint API in this repository. The current CattlePrint Android app does not call them directly.

Base address: `https://api.central.pranisheba.com.bd`

Official documentation: [PraniSheba API documentation](https://portal.central.pranisheba.com.bd/docs/)

Send the account API key in the `X-API-Key` header. Keep the key on a trusted server. Do not place it in Flutter assets, browser code, an APK, screenshots or a public repository. If a key has been included in an APK, ask PraniSheba to revoke or rotate it.

## Enroll a close muzzle photo

Uses one enrollment token when a cow is enrolled.

```bash
curl -X POST https://api.central.pranisheba.com.bd/enroll \
  -H "X-API-Key: $PRANISHEBA_API_KEY" \
  -F cow_id=BD-0001 \
  -F file=@muzzle.jpg
```

## Identify a close muzzle photo

Uses one search token for each search, whether or not it finds a match.

```bash
curl -X POST https://api.central.pranisheba.com.bd/identify \
  -H "X-API-Key: $PRANISHEBA_API_KEY" \
  -F top_k=3 \
  -F file=@muzzle.jpg
```

## Enroll from a full photo

The service crops the uploaded cow photo. This uses one enrollment token.

```bash
curl -X POST https://api.central.pranisheba.com.bd/enroll_server_crop \
  -H "X-API-Key: $PRANISHEBA_API_KEY" \
  -F cow_id=BD-0001 \
  -F file=@cow.jpg
```

## Identify from a full photo

The service crops the uploaded cow photo. This uses one search token whether or not a match is found.

```bash
curl -X POST https://api.central.pranisheba.com.bd/identify_server_crop \
  -H "X-API-Key: $PRANISHEBA_API_KEY" \
  -F top_k=3 \
  -F file=@cow.jpg
```

## Delete a cow

This operation is free and removes the cow record from the PraniSheba account.

```bash
curl -X DELETE https://api.central.pranisheba.com.bd/delete/BD-0001 \
  -H "X-API-Key: $PRANISHEBA_API_KEY"
```

## List cows

This operation is free. `limit` and `offset` can be changed for pagination.

```bash
curl "https://api.central.pranisheba.com.bd/cows?limit=100&offset=0" \
  -H "X-API-Key: $PRANISHEBA_API_KEY"
```
