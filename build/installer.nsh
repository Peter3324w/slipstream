# Lets this installer replace a Slipstream built before 2026-12-26.
#
# Those builds shipped the Android project under @capacitor/android by mistake.
# The old uninstaller first moves every file into a temp folder, and there the
# longest of those paths passes Windows' 260 character limit. The move fails,
# and the installer reports it as "Slipstream cannot be closed" even though
# nothing is running. The app never loads these files, so remove them before
# the old uninstaller runs.
!macro removeOldAndroidFiles ROOT_KEY
  ReadRegStr $R0 ${ROOT_KEY} "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $R0 != ""
    RMDir /r "$R0\resources\app.asar.unpacked\node_modules\@capacitor\android"
  ${endif}
  ClearErrors
!macroend

# Runs again in the elevated copy of the installer, which is the one allowed to
# clean an install under Program Files.
!macro customInit
  Push $R0
  !insertmacro removeOldAndroidFiles HKCU
  !insertmacro removeOldAndroidFiles HKLM
  Pop $R0
!macroend
