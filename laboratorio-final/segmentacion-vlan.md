# Segmentación por VLAN en el laboratorio

> **Estado:** Diseño (2026-12-12). Esta nota describe un alcance y una forma de prueba; no hay segmentación por VLAN desplegada ni VLAN configurada. La segmentación por VNet y NSG del [módulo 08](../08-seguridad-red-azure/README.md) se desplegó y retiró (2026-11-26/28). Los comandos de «Montaje», «Pruebas» y «Limpieza» no se han ejecutado.
>
> **Última revisión:** 2026-12-12.

Una VLAN (red de área local virtual: varias redes separadas sobre la misma infraestructura física) funciona como las puertas cortafuegos de un edificio: se comparte la instalación, pero un incendio en un ala no debe propagarse a la siguiente. En la red local del laboratorio, esa separación —con el cruce entre segmentos denegado por defecto— evita que una impresora comprometida o un aparato doméstico alcancen los equipos de administración. Esta nota fija qué aislaría una segmentación así, qué no resuelve y cómo se probaría sin comprar un switch gestionado.

**In English.** A VLAN (virtual local area network: several separate networks over the same physical infrastructure) works like the fire doors of a building: the installation is shared, but a fire in one wing should not spread to the next. On the lab's local network, that separation — with cross-segment traffic denied by default — keeps a compromised printer or a household device from reaching the administration equipment. This note sets out what such segmentation would isolate, what it does not solve, and how it would be tested without buying a managed switch.

## Por qué segmentar

- **Aislamiento de fallos.** Un dominio de broadcast (el alcance de las tramas que se difunden a todos los puertos) demasiado grande propaga tormentas, ARP y descubrimientos ruidosos. Un aparato defectuoso deja de arrastrar al resto.
- **Aislamiento de dispositivos frágiles.** Impresoras y equipos IoT (Internet de las cosas: cámaras, sensores, enchufes conectados) suelen tener firmware sin actualizar y servicios abiertos. Se les da su propio segmento y no se les deja iniciar tráfico hacia administración.
- **Mínimo privilegio en red.** Cada segmento solo alcanza lo que necesita. La administración llega a todos los dispositivos; los invitados, solo a Internet; las impresoras, a su cola y a sus actualizaciones.
- **Diagnóstico.** Cuando algo falla, el alcance está acotado: se sabe qué segmento se ve afectado y qué reglas lo cruzan. Un incidente en invitados no obliga a revisar toda la red.

Segmentar no basta por sí solo: la VLAN separa en capa 2 (nivel de enlace: tramas y direcciones MAC, sin direcciones IP) y el permiso entre segmentos lo decide un cortafuegos o un router con listas de control. Sin esa política, dos VLAN siguen siendo dos redes que alguien puede unir.

## Cuatro segmentos de ejemplo

| Segmento | Quién vive ahí | Qué necesita | Qué no debería alcanzar |
|---|---|---|---|
| **Administración** | Equipo de gestión, hipervisor, consola de red | SSH y HTTPS a los dispositivos; actualizaciones | Invitados, impresoras e IoT, salvo para administrarlos |
| **Invitados** | Portátiles y móviles de visita | Internet y DNS | Administración, impresoras, IoT y la red interna |
| **Impresoras** | Impresoras y escáneres | Cola de impresión y servidor de actualizaciones | Internet abierto, administración e IoT |
| **IoT** | Cámaras, sensores, enchufes | Su nube y, si existe, un broker local | Administración, invitados e impresoras |

La tabla fija la intención; la aplicación real necesita direccionamiento por segmento, DHCP con relay (el servidor de direcciones está en otro segmento y un intermediario reenvía las peticiones), rutas y reglas de denegación por defecto con excepciones explícitas.

## Qué no resuelve

- **Ataques de capa 2 dentro del segmento.** ARP spoofing (suplantar la identidad de otra máquina en la red local), MAC flooding (saturar la tabla del switch) o VLAN hopping (saltar de una VLAN a otra abusando de etiquetas y trunks —enlaces que transportan varias VLAN mediante etiquetas—) siguen siendo posibles si el puerto y el switch no están endurecidos.
- **Un trunk mal configurado.** Permitir todas las VLAN en un enlace, dejar la VLAN nativa por defecto o confiar en el protocolo de negociación del fabricante convierte la separación en un dibujo. La VLAN nativa (la que recibe el tráfico sin etiqueta en un trunk) no debería coincidir con una VLAN de datos: si coincide, ese tráfico acaba donde no debe.
- **Un IoT que depende de la nube.** Si la cámara habla con el servidor del fabricante por HTTPS, la segmentación no impide la salida ni la fuga de datos por esa vía, ni protege de una caída o un cambio de condiciones del proveedor. Para eso hacen falta salida restringida, DNS controlado y, si se puede, firmware local.
- **La complejidad operativa.** Cada segmento añade DHCP, rutas, reglas, inventario y pruebas. Un diseño con cuatro VLAN y ningún procedimiento de alta se degrada en cuanto alguien conecta un dispositivo «temporal» al puerto equivocado.

## Cómo probarlo sin switch gestionado

Un equipo Linux puede hacer de switch y de hosts a la vez: los **network namespaces** (espacios de red aislados dentro del mismo kernel) simulan máquinas, los **veth** (pares de interfaces virtuales conectadas entre sí) hacen de cables, un **bridge** (conmutador virtual del kernel) hace de switch y el etiquetado **802.1Q** aporta la VLAN. Con eso se demuestra el aislamiento y se ve la etiqueta; no se demuestra el comportamiento de un switch físico.

Los comandos siguientes son de diseño y **no se han ejecutado** en este repositorio. Requieren `iproute2`, `iputils` (para `ping`), `tcpdump` y permisos de root. En ellos, `pvid untagged` configura un puerto de acceso (puerto de una sola VLAN): su PVID (identificador de VLAN del puerto) asigna a esa VLAN el tráfico que entra sin etiqueta, y la salida va sin etiqueta.

### Montaje

```bash
# Switch virtual con filtrado por VLAN
ip link add br0 type bridge vlan_filtering 1
ip link set br0 up

# Dos hosts en la misma VLAN (10): control positivo
ip netns add admin
ip netns add admin2
ip link add veth-admin type veth peer name veth-admin-br
ip link set veth-admin netns admin
ip link set veth-admin-br master br0
ip link set veth-admin-br up
bridge vlan add dev veth-admin-br vid 10 pvid untagged

ip link add veth-admin2 type veth peer name veth-admin2-br
ip link set veth-admin2 netns admin2
ip link set veth-admin2-br master br0
ip link set veth-admin2-br up
bridge vlan add dev veth-admin2-br vid 10 pvid untagged

# Un host en otra VLAN (20)
ip netns add invitados
ip link add veth-invitados type veth peer name veth-invitados-br
ip link set veth-invitados netns invitados
ip link set veth-invitados-br master br0
ip link set veth-invitados-br up
bridge vlan add dev veth-invitados-br vid 20 pvid untagged

# Misma subred IP a propósito: si el ping falla, aísla la VLAN y no el direccionamiento
ip -n admin link set veth-admin up
ip -n admin addr add 192.0.2.10/24 dev veth-admin
ip -n admin2 link set veth-admin2 up
ip -n admin2 addr add 192.0.2.11/24 dev veth-admin2
ip -n invitados link set veth-invitados up
ip -n invitados addr add 192.0.2.20/24 dev veth-invitados
```

### Pruebas

| Prueba | Comando | Resultado esperado |
|---|---|---|
| Control positivo, misma VLAN | `ip netns exec admin ping -c 3 192.0.2.11` | Responde; hay comunicación dentro de la VLAN 10 |
| Aislamiento entre VLAN | `ip netns exec admin ping -c 3 192.0.2.20` | Sin respuesta; la VLAN 10 no alcanza la 20 aunque compartan subred |
| Etiquetado en un trunk | `tcpdump -i veth-trunk -nn -e vlan` mientras se lanza un ping dentro de una VLAN | Tramas con `vlan 10` o `vlan 20` |
| Configuración del bridge | `bridge vlan show` | PVID 10 o 20 en los puertos de acceso; el trunk con 10 y 20, sin PVID y con la VLAN 1 eliminada |

Para la prueba de etiquetado hace falta un puerto trunk, que no se crea en el montaje anterior:

```bash
ip link add veth-trunk type veth peer name veth-trunk-br
ip link set veth-trunk up
ip link set veth-trunk-br master br0
ip link set veth-trunk-br up
bridge vlan add dev veth-trunk-br vid 10
bridge vlan add dev veth-trunk-br vid 20
bridge vlan del dev veth-trunk-br vid 1
```

### Limpieza

```bash
ip netns del admin
ip netns del admin2
ip netns del invitados
ip link del veth-trunk-br
ip link del br0
```

### Docker no es una VLAN

Una red de Docker también separa contenedores: crea un bridge y un espacio de red propios. Sirve como analogía de segmentación y para enseñar que dos redes distintas no se ven, pero no es una VLAN: en la red bridge por defecto no hay etiqueta 802.1Q, ni trunk, ni puerto de acceso que configurar. Una red `macvlan` o `ipvlan` montada sobre una interfaz VLAN sí llevaría la etiqueta, pero eso es configuración del host, no de Docker por defecto. Una prueba con `docker network create` demuestra aislamiento lógico, no etiquetado de VLAN ni el comportamiento de un switch.

## Alcance y cierre

Esta nota no afirma un despliegue: no hay segmentación por VLAN desplegada ni VLAN configurada; la segmentación por VNet y NSG del [módulo 08](../08-seguridad-red-azure/README.md) se desplegó y retiró (2026-11-26/28). Lo que describe es el diseño y una prueba local posible. Solo una ejecución fechada que registre el control positivo, el fallo de comunicación entre VLAN, la etiqueta capturada y la limpieza permitiría subir el estado; incluso entonces la evidencia cubriría el concepto en Linux, no la configuración de un switch físico, que tiene sus propias reglas de VLAN nativa, trunks y seguridad de puerto.

Ver también la [arquitectura de referencia](arquitectura.md).
