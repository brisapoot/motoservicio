// import React, { type CSSProperties } from "react";

import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useEffect, useRef, useState } from "react";
import { useUbicaciones } from "../../Hooks/useUbicaciones";

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
if (apiKey) {
  setOptions({
    key: apiKey,
  });
}

function formatearDuracion(duracionMs: number) {
  const minutosTotales = Math.round(duracionMs / 60_000);
  if (minutosTotales >= 60) {
    return `${Math.floor(minutosTotales / 60)} h ${minutosTotales % 60} min`;
  }
  return `${minutosTotales} min`;
}

function Map() {
  // const estiloMapa: CSSProperties = {
  //   backgroundImage: `url('https://lh3.googleusercontent.com/aida-public/AB6AXuDoo_LMPqrBquOS8uGbH0GKru2VN-lEung2P1A6Z_nC9EubSFOvQpzZlDKSanrPRzR0wXWNGTaQ_8rxg3TQ0UYH5B1JtvFKvo9SUEpRddOgAukZNL5Ds3ggkpyz5aT7ncHxdOTqoo9T6moAIlnsaEg7XI2yj4zQYEFpkHGH530JGXFMGn9LV9Ob9rDjxCxJhsfZujwQeO3zU8d6w1VRkRFGifoMetCR72ea_IjAoVyR')`,
  // };

  // const estiloFont: CSSProperties = {
  //   fontVariationSettings: "FILL",
  // };

  const mapElement = useRef<HTMLDivElement>(null);
  const inicializacionIniciada = useRef(false);
  const [displayNameOrigen, setDisplayNameOrigen] = useState<string>("");
  const [displayNameDestino, setDisplayNameDestino] = useState<string>("");
  const [mapa, setMapa] = useState<google.maps.Map | null>(null);
  const marcadorConstructor = useRef<
    typeof google.maps.marker.AdvancedMarkerElement | null
  >(null);
  const marcadorOrigen =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const marcadorDestino =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const { origen, destino, solicitudRuta } = useUbicaciones();
  const lineasRuta = useRef<google.maps.Polyline[] | null>([]);
  const [isLoading, setISLoading] = useState<boolean>(Boolean(apiKey));
  const [loadError, setLoadError] = useState<string>("");

  const [resultadoRuta, setResultadoRuta] = useState<{
    solicitudId: number;
    estado: "loading" | "success" | "error";
    error?: string;
    distanciaMetros?: number;
    duracionMs?: number;
  } | null>(null);

  useEffect(() => {
  setDisplayNameOrigen(origen ? origen.nombre || origen.direccion : "");
  setDisplayNameDestino(destino ? destino.nombre || destino.direccion : "");
}, [origen, destino]);

  useEffect(() => {
    const Marcador = marcadorConstructor.current;
    if (!mapa || !Marcador) return;

    const actualizarMarcador = (
      marcadorRef: React.MutableRefObject<google.maps.marker.AdvancedMarkerElement | null>,
      ubicacion:
        | {
            latitude: number;
            longitude: number;
          }
        | null
        | undefined,
      direccion: string,
      nombre: string | null | undefined,
      setDisplayName: React.Dispatch<React.SetStateAction<string>>,
    ): google.maps.LatLngLiteral | null => {
      if (!ubicacion) {
        if (marcadorRef.current) {
          marcadorRef.current.map = null;
          marcadorRef.current = null;
        }
        setDisplayName("");
        return null;
      }

      const position: google.maps.LatLngLiteral = {
        lat: ubicacion.latitude,
        lng: ubicacion.longitude,
      };

      if (marcadorRef.current) {
        marcadorRef.current.position = position;
        marcadorRef.current.title = direccion;
      } else {
        marcadorRef.current = new Marcador({
          map: mapa,
          position,
          title: direccion,
        });
      }
      setDisplayName(nombre || direccion);
      return position;
    };

    const positionOrigen = actualizarMarcador(
      marcadorOrigen,
      origen?.ubicacion,
      origen?.direccion ?? "",
      origen?.nombre,
      setDisplayNameOrigen,
    );

    const positionDestino = actualizarMarcador(
      marcadorDestino,
      destino?.ubicacion,
      destino?.direccion ?? "",
      destino?.nombre,
      setDisplayNameDestino,
    );

    if (positionOrigen && positionDestino) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(positionOrigen);
      bounds.extend(positionDestino);
      mapa.fitBounds(bounds);
    } else if (positionOrigen) {
      mapa.panTo(positionOrigen);
    } else if (positionDestino) {
      mapa.panTo(positionDestino);
    }
  }, [mapa, origen, destino]);

  useEffect(() => {
    if (!solicitudRuta) {
      lineasRuta.current?.forEach((linea) => linea.setMap(null));
      lineasRuta.current = [];
      return;
    }

    if (!mapa) return;

    let vigente = true;
    lineasRuta.current?.forEach((linea) => linea.setMap(null));
    lineasRuta.current = [];

    const calcularRuta = async () => {
      const { ubicacion: ubicacionOrigen } = solicitudRuta.origen;
      const { ubicacion: ubicacionDestino } = solicitudRuta.destino;

      if (!ubicacionOrigen || !ubicacionDestino) {
        setResultadoRuta({
          solicitudId: solicitudRuta.id,
          estado: "error",
          error: "No se puede calcular la ruta, faltan ubicaciones",
          duracionMs: 0,
        });
        return;
      }

      try {
        setResultadoRuta({
          solicitudId: solicitudRuta.id,
          estado: "loading",
        });

        const { Route } = await importLibrary("routes");
        const { routes } = await Route.computeRoutes({
          origin: {
            lat: ubicacionOrigen.latitude,
            lng: ubicacionOrigen.longitude,
          },
          destination: {
            lat: ubicacionDestino.latitude,
            lng: ubicacionDestino.longitude,
          },
          travelMode: "DRIVING",
          routingPreference: "TRAFFIC_AWARE",
          fields: ["path", "viewport", "distanceMeters", "durationMillis"],
        });

        if (!vigente) return;

        const ruta = routes?.[0];
        if (!ruta) {
          setResultadoRuta({
            solicitudId: solicitudRuta.id,
            estado: "error",
            error: "No se pudo calcular la ruta",
          });
          return;
        }

        lineasRuta.current = ruta.createPolylines();
        lineasRuta.current.forEach((linea) => linea.setMap(mapa));
        if (ruta.viewport) {
          mapa.fitBounds(ruta.viewport);
        }

        setResultadoRuta({
          solicitudId: solicitudRuta.id,
          estado: "success",
          distanciaMetros: ruta.distanceMeters ?? undefined,
          duracionMs: ruta.durationMillis ?? undefined,
        });
      } catch (error) {
        console.log("Error al calcular la ruta", error);
        if (vigente) {
          setResultadoRuta({
            solicitudId: solicitudRuta.id,
            estado: "error",
            error: "Error al calcular la ruta",
          });
        }
      }
    };

    void calcularRuta();
    return () => {
      vigente = false;
      lineasRuta.current?.forEach((linea) => linea.setMap(null));
      lineasRuta.current = [];
    };
  }, [mapa, solicitudRuta]);

  useEffect(() => {
    if (!apiKey || !mapElement.current || inicializacionIniciada.current) {
      return;
    }

    inicializacionIniciada.current = true;

    async function inicializarMapa() {
      try {
        setISLoading(true);
        const currentPosition = await new Promise<GeolocationPosition | null>(
          (resolve) => {
            if (!navigator.geolocation) {
              resolve(null);
              return;
            }

            navigator.geolocation.getCurrentPosition(
              resolve,
              () => resolve(null),
              {
                enableHighAccuracy: true,
                timeout: 10000,
              },
            );
          },
        );
        const { Map } = await importLibrary("maps");
        const { AdvancedMarkerElement } = await importLibrary("marker");

        if (!mapElement.current) {
          return;
        }

        const position = currentPosition
          ? {
              lat: currentPosition?.coords.latitude,
              lng: currentPosition?.coords.longitude,
            }
          : {
              lat: 18.5141463,
              lng: -88.3059787,
            };

        const map = new Map(mapElement.current, {
          center: position,
          zoom: 14,
          mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID,
          mapTypeControl: false, // tab para ver Mapa o Satelite
          streetViewControl: true, //muñequito para caminar en la calle
          fullscreenControl: true, //boton para hacer full el mapa
        });
        setMapa(map);
        marcadorConstructor.current = AdvancedMarkerElement;

        if (currentPosition) {
          const locationDot = document.createElement("div");
          locationDot.className =
            "h-4 w-4 rounded-full border-2 border-white bg-blue-500 shadow-[0_0_0_8px_rgba(59,130,246,0.25)] animate-pulse";

          new AdvancedMarkerElement({
            map,
            position,
            content: locationDot,
            zIndex: 1000,
          });
        }
      } catch (error) {
        console.log("No se pudo cargar Google Maps", error);
        setLoadError("No se pudo cargar el mapa");
      } finally {
        setISLoading(false);
      }
    }

    void inicializarMapa();
  }, []);

  const mapMessage =
    loadError || (!apiKey ? "Configura tu apikey correctamente" : "");

  // Ignora el resultado anterior mientras no corresponda a la solicitud actual.
  const resultadoActual =
    solicitudRuta?.id === resultadoRuta?.solicitudId ? resultadoRuta : null;

  // Solo muestra distancia y duración cuando la solicitud terminó correctamente.
  let resumenRutaTexto: string | null = null;
  if (
    resultadoActual?.estado === "success" &&
    resultadoActual.distanciaMetros != null &&
    resultadoActual.duracionMs != null
  ) {
    // Convierte metros a kilómetros y limita la distancia a un decimal.
    const distanciaKm = (resultadoActual.distanciaMetros / 1000).toLocaleString(
      "es-MX",
      {
        maximumFractionDigits: 1,
      },
    );
    // Convierte la duración a un formato legible, por ejemplo "1 h 20 min".
    const duracion = formatearDuracion(resultadoActual.duracionMs);
    resumenRutaTexto = `${distanciaKm} km • ${duracion}`;
  }

  // Define el mensaje del encabezado según el estado actual del cálculo.
  let textoEstadoRuta = "Selecciona origen y destino";
  if (solicitudRuta) {
    // La solicitud ya existe, pero el efecto todavía no ha publicado su estado.
    if (!resultadoActual) {
      textoEstadoRuta = "Preparando ruta...";
    } else {
      switch (resultadoActual.estado) {
        case "loading":
          // La API todavía está calculando el recorrido.
          textoEstadoRuta = "Calculando ruta...";
          break;
        case "error":
          // Usa el error concreto o un mensaje general si no hay detalle.
          textoEstadoRuta =
            resultadoActual.error ?? "No se pudo calcular la ruta.";
          break;
        case "success":
          // Muestra los datos reales; si faltan, confirma que la ruta se trazó.
          textoEstadoRuta = resumenRutaTexto ?? "Ruta trazada";
          break;
      }
    }
  }

  return (
    <section className="bg-surface-container-lowest rounded-2xl border border-border-subtle overflow-hidden shadow-sm flex flex-col">
      {/* header */}
      <div className="px-5 py-3 border-b border-border-subtle/80 flex items-center justify-between">
        <h2 className="text-xs font-bold text-on-surface uppercase tracking-wider">
          Ruta Proyectada
        </h2>
        <span className="text-xs font-bold text-secondary bg-surface-container-low px-2.5 py-1 rounded-md">
          {textoEstadoRuta}
        </span>
      </div>
      {/* mapa */}
      <div className="relative w-full h-64 bg-slate-100 overflow-hidden">
        <div id="mapa" className="absolute inset-0" ref={mapElement} />
        {(isLoading || mapMessage) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100">
            {isLoading ? "Cargando Mapa ..." : mapMessage}
          </div>
        )}
      </div>
      {/* footer */}
      {(displayNameOrigen || displayNameDestino) && (
        <div className="px-5 py-3 bg-surface-container-low/50 flex items-center justify-between text-xs text-secondary border-t border-border-subtle/60">
          {displayNameOrigen && (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              <span className="text-on-surface font-medium">
                Origen: {displayNameOrigen}
              </span>
            </div>
          )}

          {displayNameOrigen && displayNameDestino && (
            <span className="text-slate-300">•</span>
          )}

          {displayNameDestino && (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-orange-600"></span>
              <span className="text-on-surface font-medium">
                Destino: {displayNameDestino}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default Map;
