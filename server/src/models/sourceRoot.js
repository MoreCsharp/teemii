module.exports = (sequelize, DataTypes) => {
  const SourceRoot = sequelize.define(
    'sourceRoot',
    {
      id: {
        allowNull: false,
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      path: {
        allowNull: false,
        type: DataTypes.STRING,
        unique: true
      },
      enabled: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      // 定时扫描开关（每个目录可以单独控制）
      autoScan: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      lastScanAt: {
        allowNull: true,
        type: DataTypes.DATE
      },
      lastScanResult: {
        allowNull: true,
        type: DataTypes.TEXT
      },
      createdAt: {
        allowNull: false,
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
      },
      updatedAt: {
        allowNull: false,
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
      }
    },
    {
      freezeTableName: true,
      timestamps: false,
      sequelize,
      modelName: 'sourceRoot'
    }
  )

  SourceRoot.associate = function (models) {
    // associations can be defined here
  }
  return SourceRoot
}
