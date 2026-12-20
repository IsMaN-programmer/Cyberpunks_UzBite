import { db } from '../config/database.js';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env, isAllowedOrigin } from '../config/env.js';
import { identityFromAccess } from './auth.js';
import { subscribeToOrderChanges } from './order-events.js';
import { branchAccess } from './restaurant-workspace.js';

const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const branchRoom = (branchId: string) => `restaurant:${branchId}`;

export function initRestaurantRealtime(http: HttpServer) {
  const io = new Server(http, {
    maxHttpBufferSize: 16 * 1024,
    cors: { origin: (origin, allow) => allow(null, origin === 'null' || isAllowedOrigin(origin)) },
    allowRequest: (req, allow) => allow(null, req.headers.origin === 'null'
      ? loopback.has(req.socket.remoteAddress ?? '')
      : isAllowedOrigin(req.headers.origin)),
  });

  io.use(async (socket, next) => {
    const { accessToken, branchId } = socket.handshake.auth;
    try {
      if (typeof accessToken !== 'string' || accessToken.length > 2500 || typeof branchId !== 'string' || branchId.length > 100) {
        throw new Error('Invalid session');
      }
      const identity = await identityFromAccess(accessToken);
      await branchAccess(identity.id, branchId);
      socket.data.branchId = branchId;
      socket.data.accessToken = accessToken;
      socket.data.expiresAt = identity.accessExpiresAt;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', socket => {
    void socket.join(branchRoom(socket.data.branchId));
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));
    socket.once('disconnect', () => clearTimeout(expiry));
  });

  const stopOrderChanges = subscribeToOrderChanges(env.DATABASE_URL, change => {
    void io.in(branchRoom(change.restaurantId)).fetchSockets().then(sockets => Promise.all(sockets.map(async socket => {
      try {
        const identity = await identityFromAccess(socket.data.accessToken);
        const access=await branchAccess(identity.id, change.restaurantId);
        if(change.kind==='delivery'&&(change.version!==undefined||change.position)){
          if(access.role==='COURIER')return;
          const branchId=change.restaurantId,orderId=change.orderId;
          socket.emit('delivery:roster-changed',{branchId});
          if(change.position&&change.assignmentId){
            const [fix]=await db.$queryRaw<Array<{lat:number;lng:number;observedAt:Date}>>`SELECT p.lat,p.lng,p."observedAt" FROM "CourierProfile" p JOIN "Dispatch" d ON d."courierId"=p.id WHERE d."orderId"=${orderId} AND d."assignmentId"=${change.assignmentId} AND d."branchId"=${branchId} AND d.stage IN ('TO_RESTAURANT','AT_RESTAURANT','TO_CUSTOMER','AT_CUSTOMER','RETURNING')`;
            if(fix?.observedAt)socket.emit('delivery:position',{branchId,orderId,assignmentId:change.assignmentId,...fix});
          }else if(change.version!==undefined)socket.emit('delivery:changed',{branchId,orderId,version:change.version});
          return;
        }
        socket.emit('order:changed', { orderId: change.orderId, kind: change.kind });
      } catch {
        socket.disconnect(true);
      }
    }))).catch(error => console.warn('Could not refresh a restaurant order event:', error.name));
  }, () => io.emit('orders:sync'));

  return async () => {
    io.close();
    await stopOrderChanges();
  };
}
