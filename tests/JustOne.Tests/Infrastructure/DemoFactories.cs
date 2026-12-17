using Microsoft.AspNetCore.Hosting;

namespace JustOne.Tests.Infrastructure;

// Starts the API the way "dotnet run -- --DemoData:Enabled=true" does: Development environment,
// demo mode on, and a copy of the generated demo photos and GIFs next to the content root.
public class DemoFactory : JustOneFactory
{
    public DemoFactory()
    {
        CopyDirectory(Path.Combine(ApiProjectFolder(), "SeedData"), Path.Combine(ContentRoot, "SeedData"));
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseEnvironment("Development");
        builder.UseSetting("DemoData:Enabled", "true");
    }

    private static void CopyDirectory(string source, string target)
    {
        Directory.CreateDirectory(target);
        foreach (var file in Directory.GetFiles(source))
        {
            File.Copy(file, Path.Combine(target, Path.GetFileName(file)));
        }

        foreach (var directory in Directory.GetDirectories(source))
        {
            CopyDirectory(directory, Path.Combine(target, Path.GetFileName(directory)));
        }
    }
}

// Demo mode without any SeedData folder: the seeder has to skip itself instead of failing.
public class DemoFactoryWithoutSeedData : JustOneFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseEnvironment("Development");
        builder.UseSetting("DemoData:Enabled", "true");
    }
}

// Same startup, but a "Production" environment: demo mode must be ignored there.
public class DemoFlagInProductionFactory : JustOneFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseEnvironment("Production");
        builder.UseSetting("DemoData:Enabled", "true");
    }
}
