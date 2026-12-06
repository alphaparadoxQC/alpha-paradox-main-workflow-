import { createClient } from '@supabase/supabase-js'

const DEFAULT_SUPABASE_URL = 'https://bhscqxhbmskytyfqrmxi.supabase.co'
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoc2NxeGhibXNreXR5ZnFybXhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwNjUwNDAsImV4cCI6MjA5MTY0MTA0MH0.FrghoSoJH5PvNmeycSM4WW5jkK6OWJz1uIxCMLURaxk'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

const supabaseUrl =
  rawUrl && !rawUrl.includes('placeholder') && !rawUrl.includes('your-project')
    ? rawUrl
    : DEFAULT_SUPABASE_URL

const supabaseAnonKey =
  rawAnonKey && rawAnonKey !== 'placeholder' && !rawAnonKey.includes('your-supabase-anon-key')
    ? rawAnonKey
    : DEFAULT_SUPABASE_ANON_KEY

// Create a single supabase client for interacting with your database
export const supabase = createClient(supabaseUrl, supabaseAnonKey)
