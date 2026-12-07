namespace HU_11_Retrospectiva.Models;

// Aporte del equipo (tabla RetroItem)
public class ItemRetro
{
    public int IdItem { get; set; }
    public int? IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string Categoria { get; set; } = "";        // positivo, mejora, accion (ck_ri_categoria)
    public string Descripcion { get; set; } = "";
    public DateTime CreadoEn { get; set; }
}
