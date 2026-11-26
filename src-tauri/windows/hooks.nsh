; Windows installer hooks for the Tauri NSIS bundle.
;
; App data now lives in %APPDATA%\com.kurocat.pet (== ${BUNDLEID}), which the stock
; uninstaller already removes when "delete app data" is checked. The legacy
; kuro-cat-pet folder (<= 5.1.0) is cleaned up here as well, under the same
; condition, so an uninstall never leaves orphan settings behind.
;
; $DeleteAppDataCheckboxState and $UpdateMode are declared by Tauri's own
; installer.nsi; this macro is expanded inside Section Uninstall, after both are set.

!macro NSIS_HOOK_POSTINSTALL
  ; Remove legacy <=v4.2 autostart registry value if present
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "KuroCatPet"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Legacy autostart value, in case the user never ran a version that cleaned it up
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "KuroCatPet"

  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    ; Pre-5.2 data directory, named after the crate instead of the bundle identifier
    RMDir /r "$APPDATA\kuro-cat-pet"
    RMDir /r "$LOCALAPPDATA\kuro-cat-pet"
  ${EndIf}
!macroend
