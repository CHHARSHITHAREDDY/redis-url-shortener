# MicroURL – Redis Powered URL Shortener

MicroURL is a high-performance URL shortening service built using **Node.js, Express, Redis, and React**.  
The project demonstrates a **cache-first backend architecture** using Redis, enabling extremely fast redirects, automatic link expiration, and real-time analytics.

Users can shorten long URLs, optionally create custom aliases, and view live click analytics through a visually interactive dashboard.

---

## Features

- URL shortening using **Base62 encoding**
- **Redis cache-first architecture** for fast redirects
- **Atomic click tracking** using Redis `INCR`
- **24-hour automatic expiration** using Redis TTL
- **Sliding window rate limiting** to prevent abuse
- **Duplicate URL detection**
- **Custom alias support**
- **Live analytics dashboard**
- **Real-time click counter animation**
- **TTL expiry countdown with progress visualization**

---

## Tech Stack

### Frontend
- React
- Axios
- CSS

### Backend
- Node.js
- Express.js

### Infrastructure
- Redis

---

## System Architecture

This design enables **O(1) lookup time for redirects** and ensures automatic cleanup through Redis TTL.

---

## Redirect Flow

1. User accesses a shortened URL  
2. Express backend queries Redis for the corresponding key  
3. Redis returns the original URL  
4. Click counter increments using the atomic `INCR` operation  
5. User is redirected instantly  

---

## Screenshots

### URL Creation Interface
![URL Creation](screenshots/ui_start.png)

### Live Analytics Dashboard
![Analytics](screenshots/ui_analytics.png)

### Duplicate URL Detection
![Duplicate](screenshots/ui_duplicate.png)