-- Remove file-log entries older than a stream id (time-based ids: "<epoch ms>-0").
-- KEYS[1] = audit:events   ARGV[1] = minimum id to keep
return redis.call('XTRIM', KEYS[1], 'MINID', ARGV[1])
