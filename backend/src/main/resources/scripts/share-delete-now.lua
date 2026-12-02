-- The owner deletes a share before it expires.
-- KEYS[1] = share:{code}   KEYS[2] = expiry:index   ARGV[1] = now (epoch ms)
-- Removes the share at once and makes its R2 object due now, so the cleanup job deletes it
-- even if the immediate delete fails. Returns the objectKey, or false if the share is gone.
local objectKey = redis.call('HGET', KEYS[1], 'objectKey')
if not objectKey then
  return false
end
redis.call('DEL', KEYS[1])
redis.call('ZADD', KEYS[2], ARGV[1], objectKey)
return objectKey
