// lib/supabaseClient.js
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://mlsdrtgmuhwuzofykiie.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1sc2RydGdtdWh3dXpvZnlraWllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4MzEwNTMsImV4cCI6MjA3NTQwNzA1M30.8GfJ_h7YLvPZSUQFrazzdTh5_szx04hkrnJlMcS3UBo'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// SQL to run in Supabase SQL Editor:
/*
CREATE TABLE schedules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  time_from TEXT NOT NULL,
  time_to TEXT NOT NULL,
  topic TEXT,
  completed BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Disable Row Level Security for public access
ALTER TABLE schedules DISABLE ROW LEVEL SECURITY;

-- OR if RLS is already enabled, create a permissive policy:
-- CREATE POLICY "Allow public access" ON schedules FOR ALL USING (true);
*/