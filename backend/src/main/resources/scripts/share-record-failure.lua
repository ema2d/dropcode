-- Count one wrong password on a share, without recreating an expired key.
-- KEYS[1] = share:{code}
-- HINCRBY keeps the key's TTL. Returns the new count, or 0 if the share is gone.
if redis.call('EXISTS', KEYS[1]) == 0 then
  return 0
end
return redis.call('HINCRBY', KEYS[1], 'failedAttempts', 1)
