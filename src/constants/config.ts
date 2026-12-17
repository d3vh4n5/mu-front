import * as pj from '../../package.json'

export const config = {
    project: {
        alias: "Mu Campana",
        icon: "",
        name: pj.name,
        version: pj.version
    },
    server: {
        version: "99b + DL"
    },
    site: {
        // URL pública (canonical, Open Graph, sitemap). Sin barra final.
        url: "https://mucampana.com",
        description: "Mu Campana: servidor privado de MU Online 99b + DL. Experiencia x100, drop 40%, resets, eventos Blood Castle, Devil Square, Chaos Castle e invasiones. Crea tu cuenta y juega gratis.",
        locale: "es_AR"
    },
    home: {
        // Servidor caído: con true, la portada muestra el aviso rojo de incidente en
        // lugar de "¡Servidor online!". Volver a false cuando el servidor esté de vuelta
        incident: false as boolean,
        // Portada: "presentacion" = banner a pantalla completa con la bienvenida encima;
        //          "compacto"     = banner con su proporción y la bienvenida dentro del contenedor
        hero: "presentacion" as "presentacion" | "compacto",
        // Apertura al público: la portada muestra una cuenta regresiva hasta esta
        // fecha (hora argentina) y deja de mostrarla un día después
        launchAt: "2026-12-07T21:00:00-03:00"
    },
    pages: {
        // Páginas internas: "franja" = encabezado bajo con el título de la página adentro;
        //                   "completo" = banner completo y el título dentro del contenedor
        hero: "franja" as "franja" | "completo"
    },
    social: {
        // Redes del servidor: se muestran en el pie de todas las páginas
        instagram: {
            user: "mu.campana",
            url: "https://www.instagram.com/mu.campana/"
        },
        discord: {
            url: "https://discord.gg/wpUTQ9bw4c"
        }
    },
    contact: {
        // Correo para consultas o problemas; se usa en todo el sitio
        email: "staff@mucampana.com"
    }
}