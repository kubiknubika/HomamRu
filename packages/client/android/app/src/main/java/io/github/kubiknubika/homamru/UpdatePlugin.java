package io.github.kubiknubika.homamru;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Обновления только из выпуска проекта; сетевые операции не занимают поток интерфейса. */
@CapacitorPlugin(name = "GameUpdate")
public class UpdatePlugin extends Plugin {
    private static final String RELEASES = "https://github.com/kubiknubika/HomamRu/releases/download/";
    private static final long MAX_APK_SIZE = 250L * 1024 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Cache-Control", "no-cache");
        connection.setRequestProperty("User-Agent", "HomamRu-Android-Updater");
        if (connection.getResponseCode() != 200) {
            connection.disconnect();
            throw new Exception("Сервер обновлений недоступен");
        }
        return connection;
    }

    private String release(PluginCall call) throws Exception {
        String channel = call.getString("channel", "stable");
        if ("stable".equals(channel)) return RELEASES + "android-latest/";
        if ("preview".equals(channel)) return RELEASES + "android-preview/";
        throw new Exception("Неизвестный канал обновлений");
    }

    private JSONObject manifest(String release) throws Exception {
        HttpURLConnection connection = open(release + "update.json");
        try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
                if (output.size() > 16384) throw new Exception("Некорректные сведения об обновлении");
            }
            JSONObject json = new JSONObject(output.toString(StandardCharsets.UTF_8.name()));
            if (json.getInt("versionCode") <= 1 ||
                !json.getString("buildId").matches("[0-9a-f]{7,40}") ||
                !json.getString("apk").matches("geroi-ru-[0-9]+-[0-9]+\\.apk") ||
                !json.getString("sha256").matches("[0-9a-f]{64}")) {
                throw new Exception("Некорректные сведения об обновлении");
            }
            return json;
        } finally {
            connection.disconnect();
        }
    }

    private long installedVersion() throws Exception {
        PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @PluginMethod
    public void check(PluginCall call) {
        worker.execute(() -> {
            try {
                JSONObject data = manifest(release(call));
                JSObject result = new JSObject();
                result.put("available", data.getInt("versionCode") > installedVersion());
                result.put("buildId", data.getString("buildId"));
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Не удалось проверить обновления", error);
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(settings);
                JSObject result = new JSObject();
                result.put("permissionRequired", true);
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Не удалось открыть настройки установки", error);
            }
            return;
        }
        worker.execute(() -> {
            File apk = new File(getContext().getCacheDir(), "update.apk");
            try {
                String release = release(call);
                JSONObject data = manifest(release);
                if (!data.getString("buildId").equals(call.getString("buildId"))) {
                    throw new Exception("Появилась другая сборка; проверьте обновления снова");
                }
                if (data.getInt("versionCode") <= installedVersion()) {
                    throw new Exception("Обновление больше не доступно");
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                HttpURLConnection connection = open(release + data.getString("apk"));
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(apk)) {
                    byte[] buffer = new byte[32768];
                    long total = 0;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        total += count;
                        if (total > MAX_APK_SIZE) throw new Exception("Файл обновления слишком большой");
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                    }
                } finally {
                    connection.disconnect();
                }
                StringBuilder hash = new StringBuilder();
                for (byte b : digest.digest()) hash.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
                if (!hash.toString().equals(data.getString("sha256"))) throw new Exception("Файл обновления повреждён");
                PackageInfo archive = getContext().getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
                long archiveVersion = archive == null ? -1 : (Build.VERSION.SDK_INT >= 28 ? archive.getLongVersionCode() : archive.versionCode);
                if (archive == null || !getContext().getPackageName().equals(archive.packageName) || archiveVersion != data.getInt("versionCode")) {
                    throw new Exception("Файл не соответствует версии приложения");
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(intent);
                        JSObject result = new JSObject();
                        result.put("permissionRequired", false);
                        call.resolve(result);
                    } catch (Exception error) {
                        call.reject("Не удалось открыть установщик Android", error);
                    }
                });
            } catch (Exception error) {
                apk.delete();
                call.reject("Не удалось скачать или проверить обновление", error);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
    }
}
