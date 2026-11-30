-- =====================================================================================
-- Sazloop — Script de la base de datos (MySQL 8.0, motor InnoDB)
-- Proyecto N.º 91 «SalvemosLaComida» — Desarrollo Web Integrado
--
-- Crea la base «sazloop» con sus 33 tablas: 31 entidades persistentes de los módulos
-- identidad, afiliación, ofertas, reservas, transacciones y experiencia, más las dos tablas
-- asociativas pack_alergenos y pack_restricciones. Incluye claves primarias, claves foráneas
-- y restricciones de unicidad.
--
-- El script se generó a partir de las entidades JPA del backend (Hibernate, dialecto MySQL),
-- por lo que coincide exactamente con el modelo del código y con el diagrama ER del informe.
--
-- Uso (MySQL Workbench: File → Open SQL Script → Ejecutar; o consola):
--     mysql -u root -p < sazloop.sql
--
-- No es obligatorio ejecutarlo: con el perfil «mysql», Spring Boot crea o actualiza las tablas
-- al arrancar (spring.jpa.hibernate.ddl-auto=update) y registra la cuenta administradora.
-- =====================================================================================

CREATE DATABASE IF NOT EXISTS sazloop
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE sazloop;

    create table administradores_plataforma (
        activo bit not null,
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        nombre varchar(120) not null,
        email_institucional varchar(150) not null,
        password_hash varchar(255) not null,
        nivel_acceso enum ('ADMINISTRADOR','SUPER_ADMINISTRADOR') not null,
        primary key (id)
    ) engine=InnoDB;

    create table alergenos (
        activo bit not null,
        id bigint not null auto_increment,
        nombre varchar(80) not null,
        descripcion varchar(300),
        primary key (id)
    ) engine=InnoDB;

    create table boletas_simuladas (
        total decimal(10,2) not null,
        fecha_emision datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        numero varchar(30) not null,
        mensaje_legal varchar(150) not null,
        primary key (id)
    ) engine=InnoDB;

    create table cancelaciones_reserva (
        importe_penalizacion decimal(10,2) not null,
        importe_reembolso decimal(10,2) not null,
        stock_devuelto bit not null,
        fecha_cancelacion datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        motivo varchar(500),
        primary key (id)
    ) engine=InnoDB;

    create table codigos_recojo (
        fecha_generacion datetime(6) not null,
        fecha_uso datetime(6),
        id bigint not null auto_increment,
        reserva_id bigint not null,
        codigo varchar(20) not null,
        estado enum ('PENDIENTE','UTILIZADO','VENCIDO') not null,
        primary key (id)
    ) engine=InnoDB;

    create table comisiones_plataforma (
        importe_base decimal(10,2) not null,
        importe_comision decimal(10,2) not null,
        ingreso_establecimiento decimal(10,2) not null,
        pendiente_por_efectivo bit not null,
        porcentaje decimal(5,4) not null,
        fecha_calculo datetime(6) not null,
        id bigint not null auto_increment,
        pago_id bigint not null,
        primary key (id)
    ) engine=InnoDB;

    create table consumidores (
        activo bit not null,
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        usuario_id bigint not null,
        primary key (id)
    ) engine=InnoDB;

    create table cuentas_establecimiento (
        activa bit not null,
        establecimiento_id bigint not null,
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        ultimo_acceso datetime(6),
        nombre_usuario varchar(80) not null,
        password_hash varchar(255) not null,
        primary key (id)
    ) engine=InnoDB;

    create table detalles_reserva (
        cantidad integer not null,
        precio_unitario decimal(10,2) not null,
        subtotal decimal(10,2) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        variante_id bigint not null,
        primary key (id),
        check ((cantidad>=1))
    ) engine=InnoDB;

    create table direcciones (
        latitud decimal(10,6),
        longitud decimal(10,6),
        id bigint not null auto_increment,
        codigo_postal varchar(10),
        numero varchar(20),
        departamento varchar(80) not null,
        distrito varchar(80) not null,
        provincia varchar(80) not null,
        direccion_linea varchar(180) not null,
        referencia varchar(250),
        primary key (id)
    ) engine=InnoDB;

    create table documentos_establecimiento (
        fecha_emision date,
        fecha_vencimiento date,
        obligatorio bit not null,
        fecha_carga datetime(6) not null,
        id bigint not null auto_increment,
        solicitud_id bigint not null,
        numero_documento varchar(80),
        url_archivo varchar(500) not null,
        tipo_documento enum ('CERTIFICADO_SANITARIO','INSPECCION_SEGURIDAD','LICENCIA_FUNCIONAMIENTO','OTRO') not null,
        primary key (id)
    ) engine=InnoDB;

    create table empresas (
        activa bit not null,
        fecha_registro datetime(6) not null,
        id bigint not null auto_increment,
        propietario_id bigint not null,
        ruc varchar(11) not null,
        nombre_comercial varchar(120) not null,
        razon_social varchar(150) not null,
        primary key (id)
    ) engine=InnoDB;

    create table establecimientos (
        direccion_id bigint not null,
        empresa_id bigint not null,
        fecha_registro datetime(6) not null,
        id bigint not null auto_increment,
        telefono varchar(20),
        nombre varchar(120) not null,
        descripcion varchar(500),
        estado enum ('ACTIVO','INACTIVO','PENDIENTE_APROBACION','SUSPENDIDO') not null,
        primary key (id)
    ) engine=InnoDB;

    create table evaluaciones_afiliacion (
        administrador_id bigint not null,
        fecha_resolucion datetime(6) not null,
        id bigint not null auto_increment,
        solicitud_id bigint not null,
        motivo varchar(500),
        decision enum ('APROBADA','RECHAZADA') not null,
        primary key (id)
    ) engine=InnoDB;

    create table impactos_co2_evitado (
        alimento_recuperado_kg decimal(10,3),
        co2_evitado_kg decimal(10,3),
        estimacion_disponible bit not null,
        fecha_registro datetime(6) not null,
        id bigint not null auto_increment,
        recojo_id bigint not null,
        metodologia varchar(300),
        primary key (id)
    ) engine=InnoDB;

    create table notificaciones (
        leida bit not null,
        fecha_creacion datetime(6) not null,
        fecha_lectura datetime(6),
        id bigint not null auto_increment,
        referencia_id bigint,
        usuario_id bigint not null,
        tipo_referencia varchar(60),
        titulo varchar(120) not null,
        mensaje varchar(1000) not null,
        tipo enum ('CAMBIO_RESERVA','DOCUMENTO_POR_VENCER','GENERAL','RECORDATORIO_RECOJO','RESULTADO_AFILIACION','SUSPENSION') not null,
        primary key (id)
    ) engine=InnoDB;

    create table ofertas_pack (
        fecha_oferta date not null,
        fecha_publicacion datetime(6) not null,
        fin_recojo datetime(6) not null,
        id bigint not null auto_increment,
        inicio_recojo datetime(6) not null,
        limite_definitivo datetime(6) not null,
        pack_id bigint not null,
        token_qr varchar(36),
        estado enum ('ACTIVA','AGOTADA','BORRADOR','CANCELADA','FINALIZADA') not null,
        primary key (id)
    ) engine=InnoDB;

    create table pack_alergenos (
        alergeno_id bigint not null,
        pack_id bigint not null,
        primary key (alergeno_id, pack_id)
    ) engine=InnoDB;

    create table pack_restricciones (
        pack_id bigint not null,
        restriccion_id bigint not null,
        primary key (pack_id, restriccion_id)
    ) engine=InnoDB;

    create table packs_sorpresa (
        activo bit not null,
        establecimiento_id bigint not null,
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        nombre varchar(120) not null,
        descripcion varchar(500) not null,
        posibles_productos varchar(1000) not null,
        primary key (id)
    ) engine=InnoDB;

    create table pagos (
        importe decimal(10,2) not null,
        simulado bit not null,
        fecha_confirmacion datetime(6),
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        contexto enum ('PRESENCIAL_QR','REMOTO') not null,
        estado enum ('CONFIRMADO','PENDIENTE','RECHAZADO') not null,
        medio_pago enum ('EFECTIVO','TARJETA_DEBITO','YAPE') not null,
        primary key (id)
    ) engine=InnoDB;

    create table propietarios_empresa (
        activo bit not null,
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        usuario_id bigint not null,
        primary key (id)
    ) engine=InnoDB;

    create table recojos (
        cuenta_establecimiento_id bigint not null,
        fecha_recojo datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        observaciones varchar(300),
        primary key (id)
    ) engine=InnoDB;

    create table reembolsos (
        importe decimal(10,2) not null,
        simulado bit not null,
        cancelacion_id bigint not null,
        fecha_registro datetime(6) not null,
        id bigint not null auto_increment,
        estado enum ('PENDIENTE','PROCESADO','RECHAZADO') not null,
        primary key (id)
    ) engine=InnoDB;

    create table resenas (
        calificacion integer not null,
        visible bit not null,
        consumidor_id bigint not null,
        establecimiento_id bigint not null,
        fecha_publicacion datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint not null,
        comentario varchar(1000),
        primary key (id),
        check ((calificacion<=5) and (calificacion>=1))
    ) engine=InnoDB;

    create table reservas (
        monto_total decimal(10,2) not null,
        resena_omitida bit not null,
        consumidor_id bigint not null,
        fecha_confirmacion datetime(6),
        fecha_creacion datetime(6) not null,
        id bigint not null auto_increment,
        oferta_id bigint not null,
        entrega_distrito varchar(80),
        entrega_direccion varchar(180),
        entrega_referencia varchar(250),
        empresa_delivery enum ('INDRIVE','PEDIDOSYA','RAPPI'),
        estado enum ('CANCELADA','CONFIRMADA','EXPIRADA','PENDIENTE_PAGO','RECOGIDA') not null,
        modalidad enum ('DELIVERY','RECOJO'),
        origen_compra enum ('PRESENCIAL_QR','REMOTA') not null,
        primary key (id)
    ) engine=InnoDB;

    create table restricciones_alimentarias (
        activa bit not null,
        id bigint not null auto_increment,
        nombre varchar(100) not null,
        descripcion varchar(300),
        primary key (id)
    ) engine=InnoDB;

    create table retenciones_stock (
        cantidad integer not null,
        consumidor_id bigint not null,
        fecha_creacion datetime(6) not null,
        fecha_expiracion datetime(6) not null,
        id bigint not null auto_increment,
        reserva_id bigint,
        variante_id bigint not null,
        estado enum ('ACTIVA','CONFIRMADA','LIBERADA','VENCIDA') not null,
        motivo enum ('COMPRA_DIGITAL','EFECTIVO_PRESENCIAL') not null,
        primary key (id),
        check ((cantidad>=1))
    ) engine=InnoDB;

    create table revisiones_documento (
        administrador_id bigint not null,
        documento_id bigint not null,
        fecha_revision datetime(6) not null,
        id bigint not null auto_increment,
        observaciones varchar(500),
        resultado enum ('APROBADO','RECHAZADO') not null,
        primary key (id)
    ) engine=InnoDB;

    create table solicitudes_afiliacion (
        establecimiento_id bigint not null,
        fecha_solicitud datetime(6) not null,
        id bigint not null auto_increment,
        estado enum ('APROBADA','EN_REVISION','PENDIENTE','RECHAZADA') not null,
        primary key (id)
    ) engine=InnoDB;

    create table suspensiones_establecimiento (
        activa bit not null,
        administrador_id bigint not null,
        establecimiento_id bigint not null,
        fecha_fin datetime(6),
        fecha_inicio datetime(6) not null,
        id bigint not null auto_increment,
        motivo varchar(500) not null,
        primary key (id)
    ) engine=InnoDB;

    create table usuarios (
        activo bit not null,
        fecha_registro datetime(6) not null,
        id bigint not null auto_increment,
        foto_perfil_tipo varchar(20),
        telefono varchar(20),
        apellidos varchar(80) not null,
        nombres varchar(80) not null,
        email varchar(150) not null,
        password_hash varchar(255) not null,
        foto_perfil tinyblob,
        primary key (id)
    ) engine=InnoDB;

    create table variantes_pack (
        activa bit not null,
        precio_descuento decimal(10,2) not null,
        precio_referencial decimal(10,2) not null,
        stock_disponible integer not null,
        stock_inicial integer not null,
        id bigint not null auto_increment,
        oferta_id bigint not null,
        tamanio enum ('GRANDE','MEDIANO','PEQUENO') not null,
        primary key (id),
        check ((stock_disponible>=0)),
        check ((stock_inicial>=0))
    ) engine=InnoDB;

    alter table administradores_plataforma
       add constraint uk_administrador_email unique (email_institucional);

    alter table alergenos
       add constraint uk_alergeno_nombre unique (nombre);

    alter table boletas_simuladas
       add constraint uk_boleta_numero unique (numero);

    alter table boletas_simuladas
       add constraint UKg7gov4wsqjft6veu568lftkyk unique (reserva_id);

    alter table cancelaciones_reserva
       add constraint UK2jd55if7yco1eu8wbb6m1j6vu unique (reserva_id);

    alter table codigos_recojo
       add constraint uk_codigo_recojo unique (codigo);

    alter table codigos_recojo
       add constraint UKqwrhcy4hmdrj57dqwp4ky25j4 unique (reserva_id);

    alter table comisiones_plataforma
       add constraint UK8i4drsu9qa16prv8vvn71ctj8 unique (pago_id);

    alter table consumidores
       add constraint UKeyo16tqx3y0ljkcthdit7mils unique (usuario_id);

    alter table cuentas_establecimiento
       add constraint uk_cuenta_establecimiento_usuario unique (nombre_usuario);

    alter table cuentas_establecimiento
       add constraint UKotxaocuscqqgf6o18vbhdm8qj unique (establecimiento_id);

    alter table empresas
       add constraint uk_empresa_ruc unique (ruc);

    alter table empresas
       add constraint UKo2ap2juubx78hq8oe65bo2u91 unique (propietario_id);

    alter table establecimientos
       add constraint UK76kd54u8e30vrmbw9dku7tkjb unique (direccion_id);

    alter table evaluaciones_afiliacion
       add constraint UKtq87fv671y8klv01vma20plgc unique (solicitud_id);

    alter table impactos_co2_evitado
       add constraint UKi0iv0f7vlagvytsrmnjw0lwjk unique (recojo_id);

    alter table ofertas_pack
       add constraint UK5hiulq1scegub0pq1llghjkft unique (token_qr);

    alter table pagos
       add constraint UKpn8lfo4dddgw287xi57lul480 unique (reserva_id);

    alter table propietarios_empresa
       add constraint UKbr2ewjb2ia6k3yp2vg32wsapk unique (usuario_id);

    alter table recojos
       add constraint UKtad8v2daoh8irl75q8q8bkory unique (reserva_id);

    alter table reembolsos
       add constraint UKp63kuq67f6slydli17k5t40pc unique (cancelacion_id);

    alter table resenas
       add constraint uk_resena_consumidor_local unique (consumidor_id, establecimiento_id);

    alter table resenas
       add constraint UKimawwhd6v826h51jaydwhb6gj unique (reserva_id);

    alter table restricciones_alimentarias
       add constraint uk_restriccion_nombre unique (nombre);

    alter table usuarios
       add constraint uk_usuario_email unique (email);

    alter table boletas_simuladas
       add constraint FKim5pexajyg6m0n1ppo0l0b972
       foreign key (reserva_id)
       references reservas (id);

    alter table cancelaciones_reserva
       add constraint FKkkikfqiw0wkc2wsy80v8511x2
       foreign key (reserva_id)
       references reservas (id);

    alter table codigos_recojo
       add constraint FK8xh77j5lclg9nn0i7cfyajly0
       foreign key (reserva_id)
       references reservas (id);

    alter table comisiones_plataforma
       add constraint FK2l02x91i6qon3wacres4oco3
       foreign key (pago_id)
       references pagos (id);

    alter table consumidores
       add constraint FKi8321uyy5ydvu4x5wo1n1lpxa
       foreign key (usuario_id)
       references usuarios (id);

    alter table cuentas_establecimiento
       add constraint FK2fhpb7ab4ihnvprte69uiplly
       foreign key (establecimiento_id)
       references establecimientos (id);

    alter table detalles_reserva
       add constraint FKtrenodldgngh4q2m4yyv3b2b2
       foreign key (reserva_id)
       references reservas (id);

    alter table detalles_reserva
       add constraint FK9p3f95wrkqmv6kfnpcuxuvhfc
       foreign key (variante_id)
       references variantes_pack (id);

    alter table documentos_establecimiento
       add constraint FKqaul3j09g6muhductujx2kku3
       foreign key (solicitud_id)
       references solicitudes_afiliacion (id);

    alter table empresas
       add constraint FK6jat6v8o6weghewwcohk6ouyq
       foreign key (propietario_id)
       references propietarios_empresa (id);

    alter table establecimientos
       add constraint FK1at1bv33dix1tl55c32pr2wgy
       foreign key (direccion_id)
       references direcciones (id);

    alter table establecimientos
       add constraint FKo82jmclmvy4q2m3s9hkhwjo60
       foreign key (empresa_id)
       references empresas (id);

    alter table evaluaciones_afiliacion
       add constraint FK8d8fau2n22gpa0w29pgn0yp0
       foreign key (administrador_id)
       references administradores_plataforma (id);

    alter table evaluaciones_afiliacion
       add constraint FK4kyigr6ptctcony22b7spwpbo
       foreign key (solicitud_id)
       references solicitudes_afiliacion (id);

    alter table impactos_co2_evitado
       add constraint FK75g4hydjxogon6rfndh9tnux4
       foreign key (recojo_id)
       references recojos (id);

    alter table notificaciones
       add constraint FK1mxbjb81ft61gwlh0kabubndc
       foreign key (usuario_id)
       references usuarios (id);

    alter table ofertas_pack
       add constraint FKbmvp43oos9g15y6hlm4t94cij
       foreign key (pack_id)
       references packs_sorpresa (id);

    alter table pack_alergenos
       add constraint FKga0ppgc2bjeefkur4duvcm002
       foreign key (alergeno_id)
       references alergenos (id);

    alter table pack_alergenos
       add constraint FKlstaarj3vbbypprhso9jb0c9o
       foreign key (pack_id)
       references packs_sorpresa (id);

    alter table pack_restricciones
       add constraint FKoy9nuse507hlh5ixqllf1inxb
       foreign key (restriccion_id)
       references restricciones_alimentarias (id);

    alter table pack_restricciones
       add constraint FK5sephvm034emrwe28w720q8vv
       foreign key (pack_id)
       references packs_sorpresa (id);

    alter table packs_sorpresa
       add constraint FK4oli5mkibaqudace7mbvus9ym
       foreign key (establecimiento_id)
       references establecimientos (id);

    alter table pagos
       add constraint FKrd490715qtq2imjqrn0rwyhsl
       foreign key (reserva_id)
       references reservas (id);

    alter table propietarios_empresa
       add constraint FKhw2hwgj6xoemhwomyol1ihl01
       foreign key (usuario_id)
       references usuarios (id);

    alter table recojos
       add constraint FKcf3wn88p8y8fd6mlnd6j7slxb
       foreign key (cuenta_establecimiento_id)
       references cuentas_establecimiento (id);

    alter table recojos
       add constraint FKj5pyk5f43xkhpuekmtk0avu34
       foreign key (reserva_id)
       references reservas (id);

    alter table reembolsos
       add constraint FK5wladnixj2ts6vp7ma6pbvq49
       foreign key (cancelacion_id)
       references cancelaciones_reserva (id);

    alter table resenas
       add constraint FK78w03i68mkib7vgt4keixa2l6
       foreign key (consumidor_id)
       references consumidores (id);

    alter table resenas
       add constraint FKbwdos7au07p4v9o2sa1sx6hxj
       foreign key (establecimiento_id)
       references establecimientos (id);

    alter table resenas
       add constraint FK79jc63qmc61cwg52fmsc0pvto
       foreign key (reserva_id)
       references reservas (id);

    alter table reservas
       add constraint FK73imk0a7mnuvur8sgsyy9jc42
       foreign key (consumidor_id)
       references consumidores (id);

    alter table reservas
       add constraint FKmdy7w6npmw9fja8023uf93b2f
       foreign key (oferta_id)
       references ofertas_pack (id);

    alter table retenciones_stock
       add constraint FK3swfjceoskswx38pr78cx9ytc
       foreign key (consumidor_id)
       references consumidores (id);

    alter table retenciones_stock
       add constraint FKbut7j21u5x4t8id8w0my5a4fb
       foreign key (reserva_id)
       references reservas (id);

    alter table retenciones_stock
       add constraint FK29mjv6gslm32vxr5oi77kluuo
       foreign key (variante_id)
       references variantes_pack (id);

    alter table revisiones_documento
       add constraint FKrsyr7uj553b9ensv5y45emg8b
       foreign key (administrador_id)
       references administradores_plataforma (id);

    alter table revisiones_documento
       add constraint FKsqkpvq5g4kka3572o64o8ma3c
       foreign key (documento_id)
       references documentos_establecimiento (id);

    alter table solicitudes_afiliacion
       add constraint FKq46fketoluprwjnk0emee5sgs
       foreign key (establecimiento_id)
       references establecimientos (id);

    alter table suspensiones_establecimiento
       add constraint FKohwxcolk25c47xvc58mfbrnqi
       foreign key (administrador_id)
       references administradores_plataforma (id);

    alter table suspensiones_establecimiento
       add constraint FKajwoqjon20lx0afq9y5gh54e5
       foreign key (establecimiento_id)
       references establecimientos (id);

    alter table variantes_pack
       add constraint FKo72aynidn1f2pfmgsdfuwv534
       foreign key (oferta_id)
       references ofertas_pack (id);
