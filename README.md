# Contest API

A production-ready REST API that aggregates upcoming programming contests from Codeforces, LeetCode, and CodeChef.

## Features

- ✅ **CORS enabled** - Configurable cross-origin resource sharing
- 🔒 **Security headers** - Helmet.js for secure HTTP headers
- 📊 **Request logging** - Morgan for HTTP request logging
- ⚡ **Rate limiting** - Protection against abuse (100 requests per 15 minutes)
- 🛡️ **Error handling** - Global error handler with environment-aware responses
- ⏱️ **Request timeouts** - 30-second timeout protection
- 🔄 **Graceful shutdown** - Proper SIGTERM/SIGINT handling

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

### Environment Variables

- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment mode (development/production)
- `ALLOWED_ORIGINS` - Comma-separated list of allowed CORS origins (use `*` for all)

## Usage

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

## API Endpoints

### GET /health

Health check endpoint.

**Response:**
```json
{
  "success": true,
  "status": "healthy",
  "timestamp": "2024-03-04T16:45:00.000Z"
}
```

### GET /contests

Fetch all upcoming contests from Codeforces, LeetCode, and CodeChef.

**Response:**
```json
{
  "success": true,
  "fetchedAt": "2024-03-04T16:45:00.000Z",
  "total": 15,
  "contests": [
    {
      "platform": "Codeforces",
      "name": "Codeforces Round #XXX",
      "url": "https://codeforces.com/contest/1234",
      "startTime": "2024-03-05T14:35:00.000Z",
      "startTimeEpoch": 1709650500,
      "duration": "02:00",
      "durationSeconds": 7200
    }
  ]
}
```

**Error Response (with partial failures):**
```json
{
  "success": true,
  "fetchedAt": "2024-03-04T16:45:00.000Z",
  "total": 10,
  "errors": {
    "codeforces": "Codeforces API error: 503"
  },
  "contests": [...]
}
```

## Rate Limiting

- **Window:** 15 minutes
- **Max requests:** 100 per IP
- **Response on limit:**
```json
{
  "success": false,
  "error": "Too many requests, please try again later."
}
```

## Security Features

### CORS
- Configurable allowed origins
- Credentials support
- 24-hour preflight cache

### Helmet.js
- Content Security Policy
- HSTS (HTTP Strict Transport Security)
- X-Frame-Options
- X-Content-Type-Options
- And more...

### Rate Limiting
- IP-based request limiting
- Standard rate limit headers
- Customizable window and max requests

## Error Handling

The API uses consistent error responses:

```json
{
  "success": false,
  "error": "Error message here"
}
```

In development mode, stack traces are included for debugging.

## Deployment

### Environment Setup

Set `NODE_ENV=production` for production deployments.

### Recommended Settings

```env
PORT=3000
NODE_ENV=production
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

### Process Management

Use a process manager like PM2 for production:

```bash
npm install -g pm2
pm2 start server.js --name contest-api
pm2 save
pm2 startup
```

## License

ISC
