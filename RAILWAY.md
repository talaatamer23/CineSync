# Hosting CineSync on Railway

CineSync has two Node.js services. Deploy both from the same GitHub repository.
The web service serves Next.js. The socket service owns the in-memory rooms.

## Service commands

| Service | Build command | Start command |
| --- | --- | --- |
| Web | `npm run build` | `npm run start:web` |
| Socket | `npm ci` | `npm run start:socket` |

Railway supplies a separate `PORT` to each service. The socket service also
accepts `SOCKET_PORT` for local use.

## Connect the services

1. Create a Railway project and add two services from the repository.
2. Set each service's start command as shown above.
3. Generate a public domain for the socket service.
4. Set `NEXT_PUBLIC_SOCKET_URL` on the web service to the socket service's
   HTTPS URL. Rebuild the web service after changing this value because
   Next.js includes it in the browser bundle at build time.
5. Generate a public domain for the web service and open it.

The socket server also uses the existing `CLIENT_ORIGIN` application setting
to identify the web application's origin. Use a single socket instance while
rooms are held in memory. A restart or sleep can erase active rooms.

The Railway Free plan has usage limits and can sleep while idle. Review usage
in the Railway dashboard before assuming a watch party will fit the allowance.
