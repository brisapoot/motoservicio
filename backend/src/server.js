import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { pool } from "./db.js";
dotenv.config();
const app = express();
const port = process.env.PORT || 3001;

const allowedOrigins = ["http://localhost:5173", "https://mi-sitio.com"];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origen no permitido por CORS"));
      }
    },
  }),
);

app.use(express.json());
//get .- consultar y devolver datos
//post.- crear un nuevo registro
//patch.- actualizar un registro existente
//delete.- eliminar un registro existente
app.get("/", async (req, res) =>
  res.json({
    message:
      "Bienvenido al backend de mi motoservicio para conectarse al frontend de la app",
  }),
);

app.get("/api/categorias", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, nombre FROM categorias ORDER BY id",
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar categorias",
    });
  }
});

app.get("/api/clientes", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nombre, apellido_paterno, apellido_materno,
        telefono, direccion, correo 
        FROM clientes ORDER BY id`,
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar clientes",
    });
  }
});

app.get("/api/pedidos", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
          pedidos.id, 
          pedidos.cliente_id,
          categorias.nombre AS categoria, 
          CONCAT_WS(' ', clientes.nombre, clientes.apellido_paterno, clientes.apellido_materno) AS cliente, 
          pedidos.estado_id,
          estados.nombre AS estado,
          estados.color AS estado_color,
          pedidos.repartidor_id,
          CONCAT_WS(' ', repartidores.nombre, repartidores.apellido_paterno, repartidores.apellido_materno) AS repartidos, 
          pedidos.precio, 
          pedidos.descripcion, 
          pedidos.destino_lat, 
          pedidos.destino_lng, 
          pedidos.creado_en, 
          pedidos.duracion_min, 
          pedidos.distancia_km, 
          pedidos.direccion_origen, 
          pedidos.direccion_destino, 
          pedidos.origen_lat, 
          pedidos.origen_lng,
          pedidos.creado_en
            FROM pedidos
            JOIN clientes ON clientes.id = pedidos.cliente_id
            JOIN categorias ON categorias.id = pedidos.categoria_id
            JOIN estados ON estados.id = pedidos.estado_id
            JOIN repartidores ON repartidores.id = pedidos.repartidor_id 
            ORDER BY pedidos.id DESC`,
    );

    setTimeout(() => {
      res.json(result.rows);
    }, 1000);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar pedidos",
    });
  }
});

app.post("/api/pedidos", async (req, res) => {
  const {
    cliente_id,
    categoria_id,
    repartidor_id,
    estado_id,
    descripcion,
    direccion_origen,
    origen_lat,
    origen_lng,
    direccion_destino,
    destino_lat,
    destino_lng,
    duracion_min,
    distancia_km,
    precio,
  } = req.body;

  // console.log("Datos recibidos:", req.body); // Agrega este log para depuración
  if (
    !cliente_id ||
    !categoria_id ||
    !repartidor_id ||
    !direccion_destino ||
    !precio === undefined
  ) {
    return res.status(400).json({
      error:
        "Los campos cliente, categoria, repartidor, direccion de destino y precio son obligatorios",
    });
  }

  try {
    let pedidioEstadoId = estado_id;
    if (!pedidioEstadoId) {
      const estado = await pool.query(
        "SELECT id FROM estados WHERE nombre = 'Pendiente' LIMIT 1",
      );
      pedidioEstadoId = estado.rows[0].id;
    }
    if (!pedidioEstadoId) {
      return res
        .status(400)
        .json({ error: "No se pudo determinar el estado del pedido" });
    }

    const result = await pool.query(
      `INSERT INTO pedidos 
        (cliente_id, categoria_id, repartidor_id, estado_id, descripcion, direccion_origen, origen_lat, origen_lng, direccion_destino, destino_lat, destino_lng, duracion_min, distancia_km, precio)
      VALUES 
        ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *`,
      [
        cliente_id,
        categoria_id,
        repartidor_id,
        pedidioEstadoId,
        descripcion,
        direccion_origen,
        origen_lat,
        origen_lng,
        direccion_destino,
        destino_lat,
        destino_lng,
        duracion_min,
        distancia_km,
        precio,
      ],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al crear el pedido",
    });
  }
});

// 1. CANCELAR PEDIDO
app.patch("/api/pedidos/:id/cancelar", async (req, res) => {
  const { id } = req.params;
  try {
    const estadoResult = await pool.query(
      "SELECT id FROM estados WHERE nombre = 'Cancelado' LIMIT 1"
    );

    if (estadoResult.rows.length === 0) {
      return res.status(400).json({ error: "No se encontró el estado 'Cancelado'" });
    }

    const estadoCanceladoId = estadoResult.rows[0].id;
    const result = await pool.query(
      "UPDATE pedidos SET estado_id = $1 WHERE id = $2 RETURNING *",
      [estadoCanceladoId, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al cancelar el pedido" });
  }
});

// 2. MODIFICAR PEDIDO
app.patch("/api/pedidos/:id", async (req, res) => {
  const { id } = req.params;
  const {
    cliente_id,
    categoria_id,
    repartidor_id,
    estado_id,
    descripcion,
    direccion_origen,
    origen_lat,
    origen_lng,
    direccion_destino,
    destino_lat,
    destino_lng,
    duracion_min,
    distancia_km,
    precio,
  } = req.body;

  try {
    const result = await pool.query(
      `UPDATE pedidos SET
        cliente_id = COALESCE($1, cliente_id),
        categoria_id = COALESCE($2, categoria_id),
        repartidor_id = COALESCE($3, repartidor_id),
        estado_id = COALESCE($4, estado_id),
        descripcion = COALESCE($5, descripcion),
        direccion_origen = COALESCE($6, direccion_origen),
        origen_lat = COALESCE($7, origen_lat),
        origen_lng = COALESCE($8, origen_lng),
        direccion_destino = COALESCE($9, direccion_destino),
        destino_lat = COALESCE($10, destino_lat),
        destino_lng = COALESCE($11, destino_lng),
        duracion_min = COALESCE($12, duracion_min),
        distancia_km = COALESCE($13, distancia_km),
        precio = COALESCE($14, precio)
      WHERE id = $15
      RETURNING *`,
      [
        cliente_id,
        categoria_id,
        repartidor_id,
        estado_id,
        descripcion,
        direccion_origen,
        origen_lat,
        origen_lng,
        direccion_destino,
        destino_lat,
        destino_lng,
        duracion_min,
        distancia_km,
        precio,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar el pedido" });
  }
});

// 3. MODIFICAR CLIENTE
app.patch("/api/clientes/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre, apellido_paterno, apellido_materno, telefono, direccion, correo } = req.body;

  try {
    const result = await pool.query(
      `UPDATE clientes SET
        nombre = COALESCE($1, nombre),
        apellido_paterno = COALESCE($2, apellido_paterno),
        apellido_materno = COALESCE($3, apellido_materno),
        telefono = COALESCE($4, telefono),
        direccion = COALESCE($5, direccion),
        correo = COALESCE($6, correo)
      WHERE id = $7
      RETURNING *`,
      [nombre, apellido_paterno, apellido_materno, telefono, direccion, correo, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar el cliente" });
  }
});

// 4. MODIFICAR CATEGORÍA
app.patch("/api/categorias/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre } = req.body;

  if (!nombre) {
    return res.status(400).json({ error: "El nombre de la categoría es obligatorio" });
  }

  try {
    const result = await pool.query(
      "UPDATE categorias SET nombre = $1 WHERE id = $2 RETURNING *",
      [nombre, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Categoría no encontrada" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar la categoría" });
  }
});

app.listen(port, () => {
  console.log(`Backend disponible en http://localhost:${port}`);
});
