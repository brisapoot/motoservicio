import React, { useEffect, useRef, useState } from "react";
import { useUbicaciones } from "../Hooks/useUbicaciones";
import { importLibrary } from "@googlemaps/js-api-loader";

interface AtributosDireccionProps {
  label: string;
  id: string;
  placeholder: string;
  isOrigin?: boolean;
}
export const AddressInput = ({
  label,
  id,
  placeholder,
  isOrigin,
}: AtributosDireccionProps) => {
  const { guardarUbicacion } = useUbicaciones();
  const [sugerencias, setSugerencias] = useState<
    google.maps.places.PlacePrediction[]
  >([]);
  const [errorDireccion, setErrorDireccion] = useState("");
  const tokenSesion =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const direccionSeleccionada = useRef("");
  const [direccion, setDireccion] = useState("");

  useEffect(() => {
    if (
      direccion.trim().length < 3 ||
      direccion == direccionSeleccionada.current
    ) {
      setSugerencias([]);
      return;
    }

    let vigente = true;
    const temporizador = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } =
          await importLibrary("places");
        tokenSesion.current ??= new AutocompleteSessionToken();

        const { suggestions } =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: direccion,
            includedRegionCodes: ["mx"],
            language: "es",
            region: "mx",
            sessionToken: tokenSesion.current,
            locationRestriction: {
              south: 18.47, //Limite sur (Rio Hondo)
              west: -88.36, //Limites oeste (salida a escarcega)
              north: 18.58, //Limites norte (hacia calderitas)
              east: -88.24, //Limites este (bahia de Chetumal)
            },
          });

        if (vigente) {
          /**
           *
           * [ {placePrediction:"Direccion 1"},
           *   {placePrediction:"Direccion 2"},
           * ]
           * ["Direccion 1", "Direccion 2"]
           */
          setSugerencias(
            suggestions.flatMap((sugerencia) =>
              sugerencia.placePrediction ? [sugerencia.placePrediction] : [],
            ),
          );
          setErrorDireccion("");
        }
      } catch (error) {
        console.log("Error al buscar direcciones en Google Places", error);
        if (vigente) {
          setSugerencias([]);
          setErrorDireccion(
            "No se pudieron cargar las sugerencias. Revisa la consola del navegador",
          );
        }
      }
    }, 300);

    return () => {
      vigente = false;
      window.clearTimeout(temporizador);
    };
  }, [direccion]);

  const seleccionarDireccion = async (
    prediction: google.maps.places.PlacePrediction,
  ) => {
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ["formattedAddress", "displayName", "location"],
      });

      const direccion = place.formattedAddress ?? place.displayName ?? "";
      const objUbicacion = {
        nombre: place.displayName ?? "",
        direccion,
        ubicacion: place.location
          ? {
              latitude: place.location.lat(),
              longitude: place.location.lng(),
            }
          : null,
        esOrigen: isOrigin ?? false,
      };

      guardarUbicacion(objUbicacion);
      console.log("Ubicacion guardada en el contexto", objUbicacion);
      direccionSeleccionada.current = direccion;
      setDireccion(direccion);
      setErrorDireccion("");
      setSugerencias([]);
      tokenSesion.current = null; // Reiniciar el token de sesión para la próxima búsqueda
    } catch (error) {
      console.log("Error al seleccionar la dirección", error);
      setErrorDireccion("Error al seleccionar la dirección");
    }
  };

  return (
    <div className="relative flex flex-col gap-1">
      <label className="text-xs font-semibold text-secondary">{label}</label>
      <input
        className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-surface text-sm text-on-surface placeholder:text-secondary/50 focus:outline-none focus:border-primary focus:bg-white transition-all"
        id={id}
        placeholder={placeholder}
        required
        type="text"
        value={direccion}
        onChange={(r) => {
          const nuevoValor = r.target.value;
          direccionSeleccionada.current = "";
          setDireccion(nuevoValor);
          guardarUbicacion({
            nombre: nuevoValor,
            direccion: nuevoValor,
            ubicacion: null,
            esOrigen: isOrigin ?? false,
          });
        }}
      />
      {sugerencias.length > 0 && (
        <ul
          className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border-subtle bg-white shadow-lg"
          role="listbox"
        >
          {sugerencias.map((sugerencia) => (
            <li key={sugerencia.placeId}>
              <button
                type="button"
                className="w-full text-left px-4 py-2 hover:bg-primary/10 focus:outline-none"
                onClick={() => seleccionarDireccion(sugerencia)}
              >
                {sugerencia.text.toString()}
              </button>
            </li>
          ))}
        </ul>
      )}
      {errorDireccion && (
        <p className="text-xs text-red-600" role="status">
          {errorDireccion}
        </p>
      )}
    </div>
  );
};
