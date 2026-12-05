# SGVP – Guía de instalación para el equipo

> Los valores sensibles (DATABASE_URL, JWT_SECRET, contraseñas, SMTP) se obtienen
> del archivo `server/.env` que se genera localmente. No se incluyen en este documento.

---

## 1. Requisitos

- **Node.js 20 o superior** (descargar la versión LTS de https://nodejs.org). npm viene incluido.
- Comprobar en una terminal:

```bash
node -v     # debe mostrar v20.x o mayor
npm -v
```

- No hace falta instalar PostgreSQL: la base de datos está en la nube (Neon) y es la misma para todos.

---

## 2. Obtener el proyecto

Elegir **una** de las dos opciones.

**Opción A – desde el zip:** descomprimir `SGVP.zip` en una carpeta, por ejemplo `SGVP`, y abrir una terminal dentro.

**Opción B – desde GitHub:**

```bash
git clone https://github.com/studetnx02/SGVP.git
cd SGVP
```

En ambos casos **no vienen los archivos `.env`** (por seguridad). Se crean en el paso 4.

---

## 3. Instalar dependencias

Desde la carpeta raíz del proyecto:

```bash
npm install
cd server
npm install
cd ..
```

---

## 4. Crear los archivos de configuración

### 4.1 `server/.env` (API)

Crear el archivo `server/.env` (dentro de la carpeta `server`) y pegar **exactamente** esto:

```env
DATABASE_URL=postgresql://usuario:clave@host/basedatos?sslmode=require
PORT=4000
JWT_SECRET=<generar-con-openssl-rand-hex-64>
JWT_EXPIRES_IN=8h
DEMO_PASSWORD=<clave-segura-de-demo>
CORS_ORIGIN=http://localhost:5180
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
CORREO_REMITENTE=Veterinaria Paraíso <no-responder@veterinariaparaiso.pe>
```

### 4.2 `.env` (frontend, en la raíz)

Crear el archivo `.env` en la carpeta raíz del proyecto con:

```env
VITE_API_URL=http://localhost:4000
```

> En Windows, si el Bloc de notas guarda el archivo como `.env.txt`, elegir "Todos los archivos" al guardar.
> Otra forma: copiar `server/.env.example` como `server/.env` y `.env.example` como `.env`, y reemplazar el contenido.

---

## 5. Ejecutar el sistema

Se necesitan **dos terminales** abiertas al mismo tiempo.

**Terminal 1 – API:**

```bash
cd server
npm run dev
```

Debe decir que el servidor escucha en el puerto 4000.

**Terminal 2 – Frontend (desde la raíz):**

```bash
npm run dev
```

---

## 6. Direcciones

| Qué | Local | En línea (producción) |
|---|---|---|
| Reserva web (clientes) | http://localhost:5180/reservar | https://sgvp-rho.vercel.app/reservar |
| Login del personal | http://localhost:5180/login | https://sgvp-rho.vercel.app/login |
| Documentación de la API (Swagger) | http://localhost:4000/api/docs | https://sgvp.onrender.com/api/docs |

> La API en Render se "duerme" si no se usa; la primera petición puede tardar ~1 minuto.

---

## 7. Usuarios de prueba

Todos usan la misma contraseña: **la que esté en `DEMO_PASSWORD` dentro de `server/.env`**

| Rol | Correo |
|---|---|
| Administrador | admin@veterinariaparaiso.pe |
| Recepcionista | recepcion@veterinariaparaiso.pe |
| Veterinario | csalas@veterinariaparaiso.pe |
| Veterinario | drios@veterinariaparaiso.pe |
| Groomer | pnunez@veterinariaparaiso.pe (**no puede iniciar sesión**, es intencional) |

> Tras **3 intentos fallidos** la cuenta se bloquea **15 minutos** (regla de seguridad del sistema).

---

## 8. Reglas importantes (léanlo antes de probar)

1. **La base de datos es compartida y es la misma que usa la versión en línea.** Lo que creen, editen o anulen lo verán todos y también aparecerá en producción.
2. **No ejecuten `npm run reset-claves`**: cambia la contraseña de todos los usuarios.
3. **`npm run sembrar-demo -- --reiniciar`** borra y vuelve a cargar los datos de demostración. Lo ejecuta **una sola persona** y solo el día de la presentación (desde la carpeta `server`).
4. **No modifiquen tablas ni columnas** de la base de datos: el esquema está congelado.
5. **Correos:** con las variables `SMTP_*` puestas, el sistema envía correos reales por Brevo (cuota gratuita limitada: 300/día).
   Para practicar sin gastar cuota, dejen vacías `SMTP_HOST`, `SMTP_USER` y `SMTP_PASS`: el sistema usa un buzón de prueba (Ethereal) y muestra en la terminal el enlace para ver el correo.
   Para comprobar el envío: `cd server` y `npm run probar-correo`.

---

## 9. Problemas frecuentes

| Síntoma | Solución |
|---|---|
| "No se pudo conectar con el servidor" en la web | La API (Terminal 1) no está corriendo, o falta el `.env` de la raíz. |
| `Port 5180 is already in use` | Ya hay otro frontend abierto: cerrarlo o cerrar esa terminal. |
| Error de CORS en el navegador | Revisar que `CORS_ORIGIN` en `server/.env` incluya `http://localhost:5180`. |
| La API no arranca y menciona `DATABASE_URL` | El archivo `server/.env` no existe, está en otra carpeta o se guardó como `.env.txt`. |
| "Cuenta bloqueada temporalmente" | Esperar 15 minutos (o probar con otro usuario). |
| `node` no se reconoce | Instalar Node.js 20+ y abrir una terminal nueva. |
