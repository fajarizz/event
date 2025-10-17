'use client'
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useEffect, useMemo, useState } from "react";

// Types for events stored in localStorage
type StoredEvent = {
  id: string
  event: string
  date: string // ISO string for date portion
  time?: string // HH:mm (optional)
}

export default function Home() {
  const formSchema = z.object({
    event: z.string().min(3, "Event name must be at least 3 characters long"),
    date: z.date(),
    time: z.string().optional(),
  })

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      event: "",
      date: new Date(),
      time: getNowHHmm(),
    },
  })

  const [events, setEvents] = useState<StoredEvent[]>([])
  const [now, setNow] = useState<number>(() => Date.now())

  // Load events once on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem("events")
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setEvents(parsed)
        }
      }
    } catch (e) {
      console.error("Failed to parse events from localStorage", e)
    }
  }, [])

  // Ticking clock for live countdowns
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    const id = (globalThis.crypto?.randomUUID?.() as string) || String(Date.now())
    const toStore: StoredEvent = {
      id,
      event: values.event,
      date: values.date.toISOString(),
      time: values.time ?? "",
    }
    const next = [...events, toStore]
    setEvents(next)
    localStorage.setItem("events", JSON.stringify(next))
    // Optionally reset only the event field
    form.reset({ ...values, event: "" })
  }

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => getTargetTime(a) - getTargetTime(b))
  }, [events])

  return (
    <div className={"p-10 max-w-2xl mx-auto space-y-6"}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className={"space-y-4"}>
          <FormField
            control={form.control}
            name={"event"}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Event Name</FormLabel>
                <FormControl>
                  <Input placeholder={"do my tasks..."} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name={"date"}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button variant="outline" className=" justify-between font-normal">
                        {field.value ? new Date(field.value).toLocaleDateString() : "Select date"}
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value as Date}
                      onSelect={(d) => d && field.onChange(d)}
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name={"time"}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Time</FormLabel>
                <FormControl>
                  <Input
                    type="time"
                    placeholder="Select time"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button type="submit" className={"w-full"}>
            Save Event
          </Button>
        </form>
      </Form>

      {/* Events List with countdowns */}
      <div className="space-y-3">
        {sortedEvents.length > 0 ? (
          sortedEvents.map((e) => {
            const target = getTargetTime(e)
            const diff = target - now
            const isPast = diff <= 0
            return (
              <div key={e.id} className="p-4 border rounded-lg bg-background">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold">{e.event}</div>
                    <div className="text-sm text-muted-foreground">
                      {formatDisplayDateTime(e)}
                    </div>
                  </div>
                  <div>
                    {isPast ? (
                      <span className="inline-flex items-center rounded-md bg-green-100 px-2 py-1 text-xs font-medium text-green-800">
                        Succeeded
                      </span>
                    ) : (
                      <span className="text-sm font-medium">{formatCountdown(diff)}</span>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        ) : (
          <div className="text-sm text-muted-foreground">No events saved yet.</div>
        )}
      </div>
    </div>
  )
}

// Helpers
function getTargetTime(e: StoredEvent): number {
  const base = new Date(e.date)
  // Default to midnight if no time provided
  if (e.time) {
    const [hStr, mStr] = e.time.split(":")
    const h = Number(hStr) || 0
    const m = Number(mStr) || 0
    base.setHours(h, m, 0, 0)
  } else {
    base.setHours(0, 0, 0, 0)
  }
  return base.getTime()
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "00d 00h 00m 00s"
  const totalSec = Math.floor(ms / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  const pad = (n: number) => n.toString().padStart(2, "0")
  return `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
}

function formatDisplayDateTime(e: StoredEvent): string {
  const d = new Date(e.date)
  const dateStr = d.toLocaleDateString()
  const time = e.time
  if (!time) return dateStr
  return `${dateStr} ${formatHHmmTo12(time)}`
}

function formatHHmmTo12(hhmm: string): string {
  const [hStr, mStr = "00"] = String(hhmm).split(":")
  let h = Number(hStr)
  if (Number.isNaN(h)) h = 0
  const ampm = h >= 12 ? "PM" : "AM"
  h = h % 12
  if (h === 0) h = 12
  const mm = mStr.padStart(2, "0")
  return `${h}:${mm} ${ampm}`
}

function getNowHHmm(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}
