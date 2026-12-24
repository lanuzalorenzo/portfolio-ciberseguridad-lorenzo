#!/usr/bin/env python3
"""Comprueba la línea AUDIT real producida por EcommerceApi en local.

Lee el extracto de consola de la API y el registro de solicitudes sintéticas.
La identidad, el método, la ruta, el estado y el traceId se extraen del log;
después se contrastan con lo observado en HTTP. No usa tokens ni claves.
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

AUDIT_RE = re.compile(
    r"^\s*AUDIT method=(?P<method>\S+) path=(?P<path>\S+) status=(?P<status>\d{3}) "
    r"user=(?P<user>\S+) traceId=(?P<trace>\S+)$"
)
CANARIOS = ["query-secret", "header-secret", "body-secret", "eyJ", "Bearer "]


def main() -> int:
    base = Path(__file__).resolve().parent
    audit_log = base / "api-audit.log"
    solicitudes_path = base / "solicitudes.jsonl"

    lineas = [line.rstrip("\n") for line in audit_log.read_text(encoding="utf-8").splitlines()]
    solicitudes = [
        json.loads(line)
        for line in solicitudes_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]

    fallos: list[str] = []
    registros: list[dict[str, str]] = []
    for numero, linea in enumerate(lineas, start=1):
        if "AUDIT method=" not in linea:
            continue
        match = AUDIT_RE.match(linea)
        if not match:
            fallos.append(f"linea {numero}: formato AUDIT no parseable: {linea!r}")
            continue
        registros.append(match.groupdict())

    por_trace = {}
    for registro in registros:
        trace = registro["trace"]
        if trace in por_trace:
            fallos.append(f"traceId duplicado en el log: {trace}")
        por_trace[trace] = registro

    print(f"lineas_audit_parseadas={len(registros)}")
    print("identidades_observadas=" + json.dumps(dict(sorted(Counter(r["user"] for r in registros).items())), ensure_ascii=False))
    print("estados_observados=" + json.dumps(dict(sorted(Counter(r["status"] for r in registros).items())), ensure_ascii=False))
    print()

    for solicitud in solicitudes:
        trace = solicitud["trace_id"]
        registro = por_trace.get(trace)
        if registro is None:
            fallos.append(f"{solicitud['caso']}: no hay linea AUDIT para traceId={trace}")
            print(f"{solicitud['caso']}: SIN LINEA para traceId={trace}")
            continue
        esperado = {
            "method": solicitud["metodo"],
            "path": solicitud["ruta"].split("?", 1)[0],
            "status": str(solicitud["estado_esperado"]),
            "user": solicitud["identidad_esperada"],
            "trace": trace,
        }
        observado = {
            "method": registro["method"],
            "path": registro["path"],
            "status": registro["status"],
            "user": registro["user"],
            "trace": registro["trace"],
        }
        coincide = observado == esperado and solicitud["estado_observado"] == solicitud["estado_esperado"]
        veredicto = "OK" if coincide else "FALLO"
        print(
            f"{solicitud['caso']}: {veredicto} "
            f"log=({registro['method']} {registro['path']} {registro['status']} {registro['user']} {registro['trace']})"
        )
        if not coincide:
            fallos.append(
                f"{solicitud['caso']}: esperado={esperado} observado={observado} "
                f"http_observado={solicitud['estado_observado']}"
            )

    esperados_trace = {s["trace_id"] for s in solicitudes}
    extras = [r for r in registros if r["trace"] not in esperados_trace]
    if extras:
        print()
        print(f"lineas_extra={len(extras)} (sonda de disponibilidad)")
        for extra in extras:
            print(
                "sonda: "
                f"log=({extra['method']} {extra['path']} {extra['status']} {extra['user']} {extra['trace']})"
            )
        for extra in extras:
            if not (
                extra["method"] == "GET"
                and extra["path"] == "/health"
                and extra["status"] == "200"
                and extra["user"] == "anonimo"
            ):
                fallos.append(f"linea AUDIT inesperada: {extra}")

    contenido = "\n".join(lineas)
    for canario in CANARIOS:
        if canario in contenido:
            fallos.append(f"marcador sensible presente en el log: {canario}")

    print()
    if fallos:
        print(f"resultado=FAIL ({len(fallos)} fallos)")
        for fallo in fallos:
            print(f"- {fallo}")
        return 1

    print("resultado=OK")
    print(f"solicitudes_verificadas={len(solicitudes)}")
    print("marcadores_sensibles_en_log=0")
    return 0


if __name__ == "__main__":
    sys.exit(main())
