package com.sazloop.shared;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;

/** Cabeceras de seguridad HTTP agregadas tras la prueba de penetración. */
class CabecerasSeguridadTests {
    private final CabecerasSeguridad filtro = new CabecerasSeguridad();

    private MockHttpServletResponse responder(String ruta) throws Exception {
        MockHttpServletRequest pedido = new MockHttpServletRequest("GET", ruta);
        MockHttpServletResponse respuesta = new MockHttpServletResponse();
        MockFilterChain cadena = new MockFilterChain();
        filtro.doFilter(pedido, respuesta, cadena);
        assertSame(pedido, cadena.getRequest(), "la petición continúa por la cadena de filtros");
        return respuesta;
    }

    @Test
    void lasPaginasYLaApiRecibenTodasLasCabeceras() throws Exception {
        for (String ruta : new String[]{"/", "/app/consumidor.html", "/api/ofertas"}) {
            MockHttpServletResponse r = responder(ruta);
            assertEquals(CabecerasSeguridad.POLITICA_CONTENIDO, r.getHeader("Content-Security-Policy"));
            assertEquals("DENY", r.getHeader("X-Frame-Options"));
            assertEquals("nosniff", r.getHeader("X-Content-Type-Options"));
            assertEquals("strict-origin-when-cross-origin", r.getHeader("Referrer-Policy"));
            assertEquals("geolocation=(self), camera=(), microphone=()", r.getHeader("Permissions-Policy"));
            assertEquals("same-origin", r.getHeader("Cross-Origin-Opener-Policy"));
            assertEquals("same-origin", r.getHeader("Cross-Origin-Resource-Policy"));
        }
    }

    @Test
    void laPoliticaSoloPermiteScriptsPropiosYDeSweetAlert() {
        String politica = CabecerasSeguridad.POLITICA_CONTENIDO;
        assertTrue(politica.contains("script-src 'self' https://cdn.jsdelivr.net "));
        assertFalse(politica.contains("script-src 'self' 'unsafe-inline'"), "no se permiten scripts en línea arbitrarios");
        assertTrue(politica.contains("frame-ancestors 'none'"));
        assertTrue(politica.contains("object-src 'none'"));
    }

    @Test
    void laHuellaCorrespondeAlScriptDeRedireccionDeNegocio() throws Exception {
        String script = "location.replace(location.hash === '#trabajador' ? 'trabajador.html' : 'empresa.html');";
        byte[] huella = MessageDigest.getInstance("SHA-256").digest(script.getBytes(StandardCharsets.UTF_8));
        assertEquals("'sha256-" + Base64.getEncoder().encodeToString(huella) + "'", CabecerasSeguridad.HUELLA_REDIRECCION_NEGOCIO);
    }

    @Test
    void laConsolaDeH2QuedaFueraDelFiltro() throws Exception {
        MockHttpServletResponse r = responder("/h2-console/login.jsp");
        assertNull(r.getHeader("Content-Security-Policy"));
        assertNull(r.getHeader("X-Frame-Options"));
    }
}
