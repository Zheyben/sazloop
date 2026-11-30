package com.sazloop.shared;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Agrega las cabeceras de seguridad HTTP a todas las respuestas (páginas y API), según las recomendaciones
 * de OWASP. Se incorporó tras la prueba de penetración con OWASP ZAP, que detectó que el servidor no las enviaba.
 * <ul>
 *   <li><b>Content-Security-Policy</b>: el navegador solo ejecuta scripts del propio sitio y de cdn.jsdelivr.net
 *       (SweetAlert2), lo que mitiga ataques XSS aunque se lograra inyectar HTML.</li>
 *   <li><b>X-Frame-Options</b> y <i>frame-ancestors</i>: impiden mostrar Sazloop dentro de un marco ajeno (clickjacking).</li>
 *   <li><b>X-Content-Type-Options</b>: el navegador respeta el tipo declarado de cada archivo (por ejemplo, los documentos subidos).</li>
 *   <li><b>Referrer-Policy</b> y <b>Permissions-Policy</b>: no se filtran rutas internas a otros sitios y solo el propio
 *       sitio puede pedir la ubicación (opción «Cerca de mí»); cámara y micrófono quedan bloqueados.</li>
 *   <li><b>Cross-Origin-Opener-Policy</b> y <b>Cross-Origin-Resource-Policy</b>: otros sitios no pueden controlar la ventana de
 *       Sazloop ni incrustar sus archivos (por ejemplo, los documentos o fotos que entrega la API).</li>
 * </ul>
 * La consola de H2 (solo existe en el perfil {@code dev}) usa marcos propios, por eso queda fuera del filtro.
 */
@Component
public class CabecerasSeguridad extends OncePerRequestFilter {

    /** Huella SHA-256 del único script en línea del sitio: la redirección de {@code app/negocio.html}. */
    static final String HUELLA_REDIRECCION_NEGOCIO = "'sha256-CfJzP4d1t0uZXlagj/wPYd8FkSr3VHXxbyNQQN5I/u4='";

    static final String POLITICA_CONTENIDO = String.join("; ",
            "default-src 'self'",
            "script-src 'self' https://cdn.jsdelivr.net " + HUELLA_REDIRECCION_NEGOCIO,
            // SweetAlert2 y las vistas aplican estilos en línea; las hojas externas son de animate.css (cdnjs).
            "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
            "img-src 'self' data: blob:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'");

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getRequestURI().startsWith("/h2-console");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain cadena)
            throws ServletException, IOException {
        response.setHeader("Content-Security-Policy", POLITICA_CONTENIDO);
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");
        // Aíslan la ventana y los archivos de Sazloop de otros sitios (recomendación de OWASP ZAP).
        response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        cadena.doFilter(request, response);
    }
}
